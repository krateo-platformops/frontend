/**
 * Signing out on one device, seen from another device of the same person.
 *
 * Two browser contexts hold two sessions of the same person (two tokens, one username). One authn stand-in serves both and follows its contract
 * (authn#282): `POST /logout` with a person's own token ends EVERY session of that person (200); a request carried by an ended session is
 * answered 401 with the cause `SessionEnded`; an older authn answers 404 to `POST /logout` and ends nothing; 503 / no answer / 500 say nothing
 * about the others.
 *
 * What is held:
 *   - device B, with entries typed and not sent, finds its session ended at its next write: the page does NOT go away. An in-place dialog titled
 *     "Sign-in ended" (never "Session expired": the clock is fine) asks for the sign-in, and what was typed is still on the page behind it.
 *   - in that dialog the username cannot be changed; the way to be somebody else is "Not you? Sign out", which leaves nothing of the first
 *     person on this browser, so the next person to sign in finds none of it.
 *   - an older authn (404): this device is signed out and says the others may not be; the other device keeps working (the test pins that).
 *   - authn that does not confirm (503 twice, or no answer): this device is signed out, says the others may not be, and the other device is
 *     still signed in exactly as that sentence says. Nobody is told "signed out" about a session that is not.
 *   - a sign-out whose answer got lost but which authn did carry out: this device says it could not confirm, and the other finds itself ended.
 *
 * Every backend is mocked with `context.route`; nothing leaves the machine. `E2E_PORT` and `E2E_LOCALE` as in signOutEverywhere.spec.ts.
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const PORTAL = `http://localhost:${PORT}`
const LOCALE = process.env.E2E_LOCALE ?? 'en-US'

test.use({ locale: LOCALE, viewport: { height: 800, width: 1240 } })

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SAVE = '/call?apiVersion=core.krateo.io%2Fv1alpha1&resource=compositiondefinitions&name=golden-path&namespace=krateo-system'
const USER_LOCALE_PATH = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})

const form = () => widget('Form', 'install', {
  actions: { rest: [{ headers: ['Content-Type: application/json'], id: 'create', resourceRefId: 'create-ref', type: 'rest' }] },
  buttonConfig: { primary: { label: 'Install blueprint' } },
  initialValues: { url: '' },
  layout: 'vertical',
  stringSchema: '{"type":"object","required":["url"],"properties":{"url":{"type":"string","title":"Chart URL"}}}',
  submitActionId: 'create',
}, [{ allowed: true, id: 'create-ref', path: SAVE, payload: {}, verb: 'POST' }])

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=install&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  install: form(),
}

const ADA = { displayName: 'Ada Lovelace', username: 'ada' }
const EVE = { displayName: 'Eve Stone', username: 'eve' }
const TYPED = 'oci://registry.example/charts/ada-typed-this'

type LogoutAnswer = { headers?: Record<string, string>; status: number } | 'lost' | 'no-answer'

/** The authn stand-in, shared by every context of a test. */
interface Authn {
  /** What POST /logout answers, in order; the last one repeats. */
  answers: LogoutAnswer[]
  /** Tokens authn has ended. */
  ended: Set<string>
  /** Every token of a person, by username. */
  sessions: Map<string, string[]>
  logouts: Array<{ authorization: string | undefined }>
  /** Writes (POST /call) that were let through, by the token that carried them. */
  writes: string[]
  /** Requests that carried a token after the device was signed out: filled per token. */
  seenAfterOut: string[]
  signedOut: Set<string>
}

const newAuthn = (answers: LogoutAnswer[]): Authn => ({ answers, ended: new Set(), logouts: [], seenAfterOut: [], sessions: new Map(), signedOut: new Set(), writes: [] })

const token = (header: string | undefined) => (header ?? '').replace(/^Bearer /, '')

const refused = (reason: string) => JSON.stringify({ code: 401, details: { causes: [{ message: reason, reason }] }, kind: 'Status', message: reason, reason: 'Unauthorized', status: 'Failure' })

const mock = async (context: BrowserContext, authn: Authn) => {
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp`, USER_LOCALE: USER_LOCALE_PATH },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/authn/strategies', (route) => route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' }))
  await context.route('**/sp/authn/basic/login', (route) => {
    const as = route.request().headers().authorization ?? ''
    const [username] = Buffer.from(as.replace(/^Basic /, ''), 'base64').toString().split(':')
    const person = username === 'eve' ? EVE : ADA
    const accessToken = `${person.username}-token-${authn.sessions.get(person.username)?.length ?? 0}`
    authn.sessions.set(person.username, [...(authn.sessions.get(person.username) ?? []), accessToken])

    return route.fulfill({ body: JSON.stringify({ accessToken, groups: [], user: { avatarURL: '', ...person } }), contentType: 'application/json' })
  })
  await context.route('**/sp/authn/logout', async (route) => {
    const bearer = token(route.request().headers().authorization)
    authn.logouts.push({ authorization: route.request().headers().authorization })
    const answer = authn.answers[Math.min(authn.logouts.length, authn.answers.length) - 1]
    const endEveryone = () => {
      const owner = [...authn.sessions.entries()].find(([, list]) => list.includes(bearer))
      for (const t of owner?.[1] ?? []) { authn.ended.add(t) }
    }
    if (answer === 'no-answer') { return route.abort('failed') }
    if (answer === 'lost') {
      endEveryone()

      return route.abort('failed')
    }
    if (answer.status === 200) { endEveryone() }

    return route.fulfill({ body: JSON.stringify({ ended: answer.status === 200 }), contentType: 'application/json', headers: answer.headers, status: answer.status })
  })
  await context.route('**/sp/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.includes('/authn/')) { return route.fallback() }
    const bearer = token(request.headers().authorization)
    if (bearer !== '' && authn.signedOut.has(bearer)) { authn.seenAfterOut.push(`${request.method()} ${url.pathname}`) }
    if (bearer !== '' && authn.ended.has(bearer)) {
      return route.fulfill({ body: refused('SessionEnded'), contentType: 'application/json', status: 401 })
    }
    // A read whose values travel in the body is a POST too, and no write.
    if (request.method() === 'POST' && !url.pathname.endsWith('/call/read')) {
      authn.writes.push(bearer)

      return route.fulfill({ body: JSON.stringify({ apiVersion: 'core.krateo.io/v1alpha1', kind: 'CompositionDefinition', metadata: { name: 'golden-path', namespace: 'krateo-system' } }), contentType: 'application/json', status: 201 })
    }
    const name = url.searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'x', namespace: 'krateo-system', orgDefault: '', personal: 'en', state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
}

/** A device of Ada's: its own browser context, signed in with its own token, on the page that holds a form. */
const device = async (browser: Browser, authn: Authn, person = ADA): Promise<{ context: BrowserContext; page: Page; token: string }> => {
  const context = await browser.newContext({ baseURL: PORTAL, locale: LOCALE, viewport: { height: 800, width: 1240 } })
  await mock(context, authn)
  const page = await context.newPage()
  const accessToken = `${person.username}-token-${authn.sessions.get(person.username)?.length ?? 0}`
  authn.sessions.set(person.username, [...(authn.sessions.get(person.username) ?? []), accessToken])
  await page.goto('/login')
  await page.evaluate(([session]) => { localStorage.setItem('K_user', JSON.stringify(session)) }, [{ accessToken, groups: [], user: { avatarURL: '', ...person } }] as const)
  await page.goto('/')
  await expect(page.getByLabel('Chart URL')).toBeVisible()

  return { context, page, token: accessToken }
}

const SIGN_OUT_BUTTON = /^(Sign out|Esci|Disconnetti)$/
const signOut = async (page: Page, authn: Authn, accessToken: string) => {
  await page.getByRole('button', { name: /^AL\b/ }).click()
  authn.signedOut.add(accessToken)
  await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click()
  await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
  // What was in flight when the button was pressed does not count: from here on this device sends nothing with the old token.
  authn.seenAfterOut.splice(0)
}

/** What B does next: it sends what it typed. */
const send = async (page: Page) => {
  await page.getByLabel('Chart URL').fill(TYPED)
  await page.getByRole('button', { name: 'Install blueprint' }).click()
  await page.locator('.ant-modal-confirm-btns .ant-btn-primary').click()
}

/** B has typed something that is not sent yet. */
const type = async (page: Page) => { await page.getByLabel('Chart URL').fill(TYPED) }

/**
 * B finds out its session was ended. The page may find out by itself (a read it makes in the background is answered 401 SessionEnded and the
 * dialog is up before anybody presses anything); if it has not within a few seconds, the person sends what was typed, which is the next request.
 */
const noticed = async (page: Page): Promise<'by itself' | 'on the next write'> => {
  try {
    await page.getByRole('dialog').waitFor({ timeout: 6000 })

    return 'by itself'
  } catch {
    await page.getByRole('button', { name: 'Install blueprint' }).click()
    await page.locator('.ant-modal-confirm-btns .ant-btn-primary').click()

    return 'on the next write'
  }
}

const ENDED_TITLE = /Sign-in ended|Accesso terminato|Sessione terminata/
const EXPIRED_TITLE = /Session expired|Sessione scaduta/
const SIGNED_OUT_HERE = /You’re signed out on this device|La sessione su questo dispositivo è chiusa/

test.describe('a second device of the same person', () => {
  test('A signs out: B finds its session ended, says so in place, and keeps what was typed', async ({ browser }) => {
    const authn = newAuthn([{ status: 200 }])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await type(there.page)
    await signOut(here.page, authn, here.token)
    expect(authn.logouts).toEqual([{ authorization: `Bearer ${here.token}` }])
    expect(authn.ended.has(there.token), 'authn ended the other device’s session too').toBe(true)
    await noticed(there.page)
    const dialog = there.page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect(authn.writes, 'the ended session wrote nothing').toEqual([])
    // The page is still there under the dialog, with the entry in it, and the address did not change.
    await expect(there.page.getByLabel('Chart URL')).toHaveValue(TYPED)
    await expect(there.page).toHaveURL(`${PORTAL}/`)
    // The username cannot be changed in the dialog (nobody signs in as somebody else over this page's entries).
    await expect(dialog.getByLabel(/Username|Nome utente/)).toHaveAttribute('readonly', '')
    await here.context.close()
    await there.context.close()
  })

  test('B signs in again in the dialog: the same page, the same entry, and sending it works with the new session', async ({ browser }) => {
    const authn = newAuthn([{ status: 200 }])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await type(there.page)
    await signOut(here.page, authn, here.token)
    await noticed(there.page)
    const dialog = there.page.getByRole('dialog')
    await dialog.getByLabel('Password').fill('pw')
    await dialog.getByRole('button', { name: /Sign in|Accedi/ }).first().click()
    await expect(dialog).toHaveCount(0)
    await expect(there.page.getByLabel('Chart URL')).toHaveValue(TYPED)
    await there.page.getByRole('button', { name: 'Install blueprint' }).click()
    await there.page.locator('.ant-modal-confirm-btns .ant-btn-primary').click()
    await expect.poll(() => authn.writes.length).toBe(1)
    expect(authn.writes[0], 'the write is carried by the new session, not the ended one').not.toBe(there.token)
    await here.context.close()
    await there.context.close()
  })

  test('"Not you? Sign out" in B’s dialog: nothing of the first person stays here for the next person who signs in', async ({ browser }) => {
    const authn = newAuthn([{ status: 200 }, { status: 401 }])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await type(there.page)
    await signOut(here.page, authn, here.token)
    await noticed(there.page)
    await there.page.getByRole('dialog').getByRole('button', { name: /Not you|Non sei tu/ }).click()
    await expect(there.page.getByLabel(/Username|Nome utente/)).toBeVisible()
    const leftovers = async () => there.page.evaluate(async () => JSON.stringify([
      { ...localStorage }, { ...sessionStorage }, document.cookie,
      typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [],
      'caches' in window ? await caches.keys() : [],
    ]))
    const after = await leftovers()
    for (const secret of [TYPED, 'ada-token', 'Ada Lovelace']) { expect(after, `"${secret}" is left on the browser after the sign-out`).not.toContain(secret) }
    // Eve signs in on the same browser: her page opens with nothing of Ada's typed text, and her storage holds nothing of Ada.
    await there.page.getByLabel(/Username|Nome utente/).fill('eve')
    await there.page.getByLabel('Password').fill('pw')
    await there.page.getByRole('button', { name: /Sign in|Accedi/ }).first().click()
    await expect(there.page.getByLabel('Chart URL')).toBeVisible()
    await expect(there.page.getByLabel('Chart URL')).toHaveValue('')
    const eve = await leftovers()
    for (const secret of [TYPED, 'ada-token', 'Ada Lovelace']) { expect(eve, `"${secret}" reached the next person`).not.toContain(secret) }
    await here.context.close()
    await there.context.close()
  })

  test('an older authn (404 on POST /logout): this device is signed out and says the others may not be; the other device keeps working', async ({ browser }) => {
    const authn = newAuthn([{ status: 404 }])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await signOut(here.page, authn, here.token)
    await expect(here.page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    expect(await here.page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    // Nothing was promised for the other device, and authn did end nothing: B writes as before.
    await send(there.page)
    await expect(there.page.getByRole('dialog')).toHaveCount(0)
    expect(authn.writes).toEqual([there.token])
    await here.context.close()
    await there.context.close()
  })

  for (const [name, answers] of [
    ['503 twice', [{ headers: { 'Retry-After': '1' }, status: 503 }]],
    ['500', [{ status: 500 }]],
    ['no answer', ['no-answer']],
  ] as Array<[string, LogoutAnswer[]]>) {
    test(`${name}: this device is signed out and says the others may not be, and the other device is in fact still signed in`, async ({ browser }) => {
      const authn = newAuthn(answers)
      const here = await device(browser, authn)
      const there = await device(browser, authn)
      await signOut(here.page, authn, here.token)
      await expect(here.page.getByText(SIGNED_OUT_HERE)).toBeVisible()
      expect(await here.page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
      // The sentence is true: B is not ended and goes on working.
      expect(authn.ended.size).toBe(0)
      await send(there.page)
      await expect(there.page.getByRole('dialog')).toHaveCount(0)
      expect(authn.writes).toEqual([there.token])
      // And this device never goes on speaking with the token it signed out with, after the sign-out call.
      await here.page.waitForTimeout(500)
      expect(authn.seenAfterOut.filter((line) => !line.includes('/authn/')), 'requests carried by the signed-out token after the sign-out').toEqual([])
      await here.context.close()
      await there.context.close()
    })
  }

  test('the answer is lost but authn did end the sessions: this device says it could not confirm, and the other finds itself ended', async ({ browser }) => {
    const authn = newAuthn(['lost'])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await type(there.page)
    await signOut(here.page, authn, here.token)
    await expect(here.page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    await noticed(there.page)
    await expect(there.page.getByRole('dialog')).toBeVisible()
    await expect(there.page.getByLabel('Chart URL')).toHaveValue(TYPED)
    await here.context.close()
    await there.context.close()
  })

  // The dialog B shows when it finds out by itself (its live stream, GET /events/notifications, is answered 401 SessionEnded) is raised with the answer's cause,
  // as the write path does, so it says "Sign-in ended" and not "Session expired", which would not be true of a session ended from another device.
  // The stand-in answers the stream with the cause: this proves the portal's side. What the real sse-proxy answers to an ended sign-in is not proven here.
  test('the dialog the stream raises says the sign-in ended, not that it expired', async ({ browser }) => {
    const authn = newAuthn([{ status: 200 }])
    const here = await device(browser, authn)
    const there = await device(browser, authn)
    await type(there.page)
    await signOut(here.page, authn, here.token)
    await expect(there.page.getByRole('dialog')).toBeVisible()
    await expect(there.page.getByRole('dialog')).toContainText(ENDED_TITLE)
    await expect(there.page.getByRole('dialog').getByText(EXPIRED_TITLE), 'the clock is fine: it must not say expired').toHaveCount(0)
    await here.context.close()
    await there.context.close()
  })
})
