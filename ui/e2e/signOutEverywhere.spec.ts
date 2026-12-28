/**
 * Signing out ends the session on every device: `POST /logout` with the person's own token, in a real browser against the built app.
 *
 * What the person sees follows what authn answered, and the sign-out itself always goes on locally:
 *   200            -> the sign-in page, nothing said
 *   404 / 401 / 403 -> the sign-in page says the same as for no answer (nothing is known to have ended on other devices)
 *   503 + Retry-After then 200 -> the same call is repeated once, and the sign-in page says nothing
 *   500 / no answer -> the sign-in page says, once, that this device is signed out and the others could not be confirmed
 *
 * With the provider part switched on (authn's `signOutAuthCodeURL` and `signOutPath`), the browser goes on to the identity provider with `prompt=none`
 * and comes back to `/auth` with a code, which is sent to `POST /oidc/logout`; the provider is a second ORIGIN (`https://idp.test`) that answers with a
 * real 302. Without them, the sign-out is today's: through the provider's own end-session address.
 *
 * Every backend is mocked with `context.route`; nothing leaves the machine. `E2E_PORT`, `E2E_LOCALE`, `E2E_WIDTH` and `E2E_SHOTS` as in
 * secondFactorSignIn.spec.ts.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const PORTAL = `http://localhost:${PORT}`
const LOCALE = process.env.E2E_LOCALE ?? 'en-US'
const SHOTS = process.env.E2E_SHOTS ?? ''
const WIDTH = Number(process.env.E2E_WIDTH ?? 1240)

test.use({ locale: LOCALE, viewport: { height: 800, width: WIDTH } })

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, resourceFullName: 'orders', verb: 'GET' }]),
  orders: widget('Paragraph', 'orders', { text: 'The orders page' }),
}
const IDP = 'https://idp.test'
const USER_LOCALE_PATH = `/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system`
const BOB = { accessToken: 'bob-token', groups: [], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }

/** What the provider and authn's provider part answer on the sign-out trip. */
type ProviderAnswer = { provider: string } | { status: number } | 'no-answer'

type LogoutAnswer = { headers?: Record<string, string>; status: number } | 'no-answer'

interface World {
  /** What POST /logout answers, in order; the last one repeats. */
  answers: LogoutAnswer[]
  /** Every call that reached /logout. */
  logouts: Array<{ authorization: string | undefined; method: string }>
  /** The provider's answer at /auth for the prompt=none request: a code, or an error. */
  idp: 'code' | 'login_required' | 'server_error'
  /** Every request that reached the provider, in order. */
  idpSaw: string[]
  /** What POST /oidc/logout answers. */
  providerEnd: ProviderAnswer
  /** What it was sent. */
  providerCalls: Array<{ authorization?: string; code?: string; name: string | null; verifier?: string }>
  /** Released by the test: while set, /logout is held. */
  hold?: Promise<void>
  /** The Retry-After the sign-in answers with, when it answers 401 SessionEnded. */
  retryAfter?: string
}

const newWorld = (answers: LogoutAnswer[]): World => ({ answers, idp: 'code', idpSaw: [], logouts: [], providerCalls: [], providerEnd: { provider: 'ended' } })

const mock = async (page: Page, world: World) => {
  const context = page.context()
  await context.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp`, USER_LOCALE: USER_LOCALE_PATH },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'bob-settings', namespace: 'krateo-system', orgDefault: '', personal: 'it', state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await context.route('**/sp/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]),
    contentType: 'application/json',
  }))
  await context.route('**/sp/authn/logout', async (route) => {
    const request = route.request()
    if (world.hold) { await world.hold }
    world.logouts.push({ authorization: request.headers().authorization, method: request.method() })
    const answer = world.answers[Math.min(world.logouts.length, world.answers.length) - 1]
    if (answer === 'no-answer') { return route.abort('failed') }

    return route.fulfill({ body: JSON.stringify({ ended: true }), contentType: 'application/json', headers: answer.headers, status: answer.status })
  })
  await context.route(`${IDP}/auth**`, (route) => {
    const url = new URL(route.request().url())
    world.idpSaw.push(`auth prompt=${url.searchParams.get('prompt')} method=${url.searchParams.get('code_challenge_method')} state=${url.searchParams.get('state')?.slice(0, 10)}`)
    const back = new URL(`${PORTAL}/auth`)
    back.searchParams.set('kind', 'oidc')
    back.searchParams.set(world.idp === 'code' ? 'code' : 'error', world.idp === 'code' ? 'provider-code' : world.idp)
    back.searchParams.set('state', url.searchParams.get('state') ?? '')

    return route.fulfill({ headers: { location: back.toString() }, status: 302 })
  })
  await context.route(`${IDP}/logout**`, (route) => {
    world.idpSaw.push('provider own end-session page')

    return route.fulfill({ body: '<html><body>provider sign-out page</body></html>', contentType: 'text/html' })
  })
  await context.route('**/sp/authn/oidc/logout**', async (route) => {
    const request = route.request()
    const headers = request.headers()
    world.providerCalls.push({ authorization: headers.authorization, code: headers['x-auth-code'], name: new URL(request.url()).searchParams.get('name'), verifier: headers['x-code-verifier'] })
    const answer = world.providerEnd
    if (answer === 'no-answer') { return route.abort('failed') }
    if ('status' in answer) { return route.fulfill({ body: JSON.stringify({ code: answer.status, details: { causes: [{ message: 'x', reason: 'TokenExpired' }] }, kind: 'Status', status: 'Failure' }), contentType: 'application/json', status: answer.status }) }

    return route.fulfill({ body: JSON.stringify(answer), contentType: 'application/json' })
  })
}

/** The provider's own sign-out address and, when the install switched the provider part on, what authn gave for it (utils/idpLogout). */
const IDP_RECORD = { clientID: 'portal', endSessionURL: `${IDP}/logout` }
const IDP_RECORD_WITH_TRIP = { ...IDP_RECORD, signOut: { address: `${IDP}/auth?client_id=portal&prompt=none&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&response_type=code&scope=openid&state=authn-state`, name: 'keycloak', path: '/oidc/logout' } }

/** A session is in storage, put there once (an init script would put it back after the sign-out wiped it). */
const signedIn = async (page: Page, provider?: typeof IDP_RECORD | typeof IDP_RECORD_WITH_TRIP) => {
  await page.goto('/login')
  await page.evaluate(([session, record]) => {
    localStorage.setItem('K_user', JSON.stringify(session))
    if (record) { localStorage.setItem('K_idp_logout', JSON.stringify(record)) }
  }, [BOB, provider ?? null] as const)
}

const shot = async (page: Page, name: string) => {
  if (SHOTS === '') { return }
  await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${WIDTH}.png` })
}

const SIGN_OUT_BUTTON = /^(Sign out|Esci|Disconnetti)$/

/**
 * The account menu, open and at rest. It grows out of its corner while it opens, so a click aimed at the button during those first
 * milliseconds lands beside it and nothing is sent. A person cannot be that fast; the test waits until the menu stands still.
 */
const openAccountMenu = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^BB\b/ }).click()
  await expect(page.getByRole('button', { name: SIGN_OUT_BUTTON })).toBeVisible()
  await expect(page.locator('.ant-popover')).not.toHaveClass(/ant-zoom-big/)
}

const signOutFromMenu = async (page: Page) => {
  await openAccountMenu(page)
  await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click()
  await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
}

const SIGNED_OUT_HERE = /You’re signed out on this device|La sessione su questo dispositivo è chiusa/

test.describe('signing out ends the session everywhere', () => {
  test('200: the call carries the person’s own token, the sign-in page says nothing, nothing of the person stays', async ({ page }) => {
    const world = newWorld([{ status: 200 }])
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toEqual([{ authorization: 'Bearer bob-token', method: 'POST' }])
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    await shot(page, 'sign-out-ended')
  })

  test('404 (an older authn without the route): the sign-out goes on locally and says the others could not be confirmed', async ({ page }) => {
    const world = newWorld([{ status: 404 }])
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(1)
    await expect(page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
  })

  test('503 with Retry-After, then 200: the same call is repeated once and the page says nothing', async ({ page }) => {
    const world = newWorld([{ headers: { 'Retry-After': '1' }, status: 503 }, { status: 200 }])
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(2)
    expect(world.logouts.every((call) => call.authorization === 'Bearer bob-token')).toBe(true)
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
  })

  test('503 twice: never a third call; the page says this device is signed out and the others could not be confirmed, once', async ({ page }) => {
    const world = newWorld([{ headers: { 'Retry-After': '1' }, status: 503 }])
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(2)
    await expect(page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    await shot(page, 'sign-out-unconfirmed')
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    // Said once: a reload of the sign-in page does not say it again.
    await page.reload()
    await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
  })

  test('no answer at all: the sign-out still finishes within the five seconds and says the others could not be confirmed', async ({ page }) => {
    const world = newWorld(['no-answer'])
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(1)
    await expect(page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
  })

  const SESSION_ENDED_TITLE = /You’ve just been signed out|La tua sessione è appena stata chiusa/

  /**
   * The ways out that are not the account menu: the /logout address (the error pages lead there) and the session-expired window. Each makes
   * the same call with the person's token, and finishes when authn or the config gives no answer.
   */
  const config = ['', 'unreadable', 'silent'] as const
  for (const broken of config) {
    test(`the /logout address${broken === '' ? '' : `, with a config that is ${broken}`}: one call with the token, and signed out`, async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      await mock(page, world)
      await signedIn(page)
      if (broken !== '') {
        await page.context().route('**/config/config.json', (route) => (broken === 'unreadable' ? route.fulfill({ body: 'gone', status: 500 }) : new Promise<void>(() => undefined)))
      }
      await page.goto('/logout', { waitUntil: 'commit' })
      await page.waitForURL(`${PORTAL}/login`, { timeout: 15_000, waitUntil: 'commit' })
      await expect.poll(() => page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
      // Without a config the address is not known: no call, and the note for the sign-in page says it.
      expect(world.logouts).toHaveLength(broken === '' ? 1 : 0)
      expect(await page.evaluate(() => sessionStorage.getItem('KrateoSignedOutHere'))).toBe(broken === '' ? null : '1')
    })
  }

  test('the /logout address with authn not answering: signed out within the limit, and the sign-in page says so', async ({ page }) => {
    const world = newWorld(['no-answer'])
    world.hold = new Promise<void>(() => undefined)
    await mock(page, world)
    await signedIn(page)
    await page.goto('/logout')
    await page.waitForURL(`${PORTAL}/login`, { timeout: 15_000 })
    await expect(page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
  })

  for (const [button, path, named] of [[/^(Sign out|Esci)$/, '"Sign out"', false], [/Not you|Non sei tu/, '"Not you? Sign out"', true]] as const) {
    for (const answer of [401, 200] as const) {
      test(`session expired, ${path}, authn ${answer}: one call with the token${answer === 200 ? '' : ', and the sign-in page says the others could not be confirmed'}`, async ({ page }) => {
        const world = newWorld([{ status: answer }])
        await mock(page, world)
        await signedIn(page)
        // A session without a name has no name row in the window: its way out is the plain button.
        if (!named) {
          await page.evaluate(() => { localStorage.setItem('K_user', JSON.stringify({ accessToken: 'bob-token', groups: [], user: {} })) })
        }
        await page.context().route('**/sp/authn/strategies', (route) => route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' }))
        await page.context().route('**/sp/call**', (route) => route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 }))
        await page.goto('/')
        await page.getByRole('dialog').getByRole('button', { name: button }).click()
        await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
        expect(world.logouts).toEqual([{ authorization: 'Bearer bob-token', method: 'POST' }])
        await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(answer === 200 ? 0 : 1)
        await shot(page, `sign-out-session-expired-${answer}`)
      })
    }
  }

  /** The sign-in form answered 401 SessionEnded (authn: a sign-in began just after a sign-out ended everything), with a wait or without. */
  const signInRefused = async (page: Page, retryAfter: string | undefined) => {
    const world = newWorld([{ status: 200 }])
    await mock(page, world)
    await page.context().route('**/sp/authn/basic/login', (route) => route.fulfill({
      body: JSON.stringify({ code: 401, details: { causes: [{ message: 'session ended', reason: 'SessionEnded' }] }, kind: 'Status', message: 'session ended', reason: 'Unauthorized', status: 'Failure' }),
      contentType: 'application/json',
      headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter },
      status: 401,
    }))
    await page.goto('/login')
    await page.getByLabel(/Username|Nome utente/).fill('bob')
    await page.getByLabel('Password').fill('pw')
    await page.getByRole('button', { name: /Sign in|Accedi/ }).first().click()
    await expect(page.getByText(SESSION_ENDED_TITLE).first()).toBeVisible()
    await expect(page).toHaveURL(`${PORTAL}/login`)
  }

  test('another device ended this session, authn names no wait: a warning, one sentence, no number invented', async ({ page }) => {
    await signInRefused(page, undefined)
    await expect(page.getByText(/Please sign in again|Accedi di nuovo/).first()).toBeVisible()
    await expect(page.getByText(/Try again in|Riprova tra/)).toHaveCount(0)
    expect(await page.locator('.ant-alert-warning').count(), 'a warning, not an error').toBe(1)
    expect(await page.locator('.ant-alert-error').count()).toBe(0)
    await shot(page, 'session-just-ended')
  })

  test('another device ended this session, authn names a wait: the number is the header’s, in whole seconds', async ({ page }) => {
    await signInRefused(page, '2')
    await expect(page.getByText(/Try again in 2 seconds|Riprova tra 2 secondi/)).toBeVisible()
    await shot(page, 'session-just-ended-wait')
  })

  test('through an identity provider: the return answered 401 SessionEnded says it as a page, with the way to start again', async ({ page }) => {
    const world = newWorld([{ status: 200 }])
    await mock(page, world)
    await page.context().route('**/sp/authn/strategies', (route) => route.fulfill({
      body: JSON.stringify([{
        extensions: { authCodeURL: `${IDP}/auth?client_id=portal&state=x`, clientID: 'portal', endSessionURL: `${IDP}/logout`, redirectURL: `${PORTAL}/auth?kind=oidc` },
        graphics: { displayName: 'Login with OIDC', icon: 'key' },
        kind: 'oidc',
        name: 'keycloak',
        path: '/oidc/login',
      }]),
      contentType: 'application/json',
    }))
    await page.context().route('**/sp/authn/oidc/login**', (route) => route.fulfill({
      body: JSON.stringify({ code: 401, details: { causes: [{ message: 'session ended', reason: 'SessionEnded' }] }, kind: 'Status', message: 'session ended', reason: 'Unauthorized', status: 'Failure' }),
      contentType: 'application/json',
      headers: { 'Retry-After': '2' },
      status: 401,
    }))
    await page.goto('/login')
    await page.getByRole('button', { name: /OIDC/ }).click()
    await expect(page.getByText(SESSION_ENDED_TITLE).first()).toBeVisible()
    await expect(page.getByText(/Try again in 2 seconds|Riprova tra 2 secondi/)).toBeVisible()
    await expect(page.getByRole('link', { name: /Start the sign-in again|Avvia di nuovo l’accesso/ })).toBeVisible()
    await shot(page, 'session-just-ended-provider')
  })

  test('while signing out: the entry says so and cannot be pressed twice, and it is one call', async ({ page }) => {
    let release: () => void = () => undefined
    const world = newWorld([{ status: 200 }])
    world.hold = new Promise<void>((resolve) => { release = resolve })
    await mock(page, world)
    await signedIn(page)
    await openAccountMenu(page)
    await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click({ noWaitAfter: true })
    const busy = page.getByRole('button', { name: /Signing out|Disconnessione in corso/ })
    await expect(busy).toBeVisible()
    await expect(busy).toBeDisabled()
    await shot(page, 'signing-out')
    release()
    await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
    expect(world.logouts).toHaveLength(1)
  })

  test.describe('the provider part switched on', () => {
    test('ended: the browser goes to the provider with prompt=none and PKCE, authn is sent the ended token, the code and the verifier, and the sign-in page says nothing', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      await mock(page, world)
      await signedIn(page, IDP_RECORD_WITH_TRIP)
      await signOutFromMenu(page)
      expect(world.idpSaw).toHaveLength(1)
      expect(world.idpSaw[0]).toMatch(/^auth prompt=none method=S256 state=krateo-so-/)
      expect(world.providerCalls).toHaveLength(1)
      expect(world.providerCalls[0]).toMatchObject({ authorization: 'Bearer bob-token', code: 'provider-code', name: 'keycloak' })
      expect(world.providerCalls[0].verifier).toMatch(/^[\w-]{43}$/)
      await expect(page).toHaveURL(`${PORTAL}/login`)
      await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
      // Nobody signed in, and the ended token is gone from this tab.
      expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain('bob-token')
      expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    })

    test('none (the provider’s session belongs to somebody else): the sign-in page', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      world.providerEnd = { provider: 'none' }
      await mock(page, world)
      await signedIn(page, IDP_RECORD_WITH_TRIP)
      await signOutFromMenu(page)
      await expect(page).toHaveURL(`${PORTAL}/login`)
      expect(world.idpSaw).not.toContain('provider own end-session page')
    })

    test('login_required is the normal answer: the sign-in page, authn is not called, nobody is signed in', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      world.idp = 'login_required'
      await mock(page, world)
      await signedIn(page, IDP_RECORD_WITH_TRIP)
      await signOutFromMenu(page)
      await expect(page).toHaveURL(`${PORTAL}/login`)
      expect(world.providerCalls).toHaveLength(0)
      expect(world.idpSaw).not.toContain('provider own end-session page')
      expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    })

    test('unconfirmed: the provider’s own sign-out page, as today', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      world.providerEnd = { provider: 'unconfirmed' }
      await mock(page, world)
      await signedIn(page, IDP_RECORD_WITH_TRIP)
      await openAccountMenu(page)
      await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click()
      await expect(page.getByText('provider sign-out page')).toBeVisible()
      expect(world.idpSaw.at(-1)).toBe('provider own end-session page')
    })

    test('an error from authn’s part (403 ProviderSignOutNotEnabled) is unconfirmed too, and the sign-out from Krateo stands', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      world.providerEnd = { status: 403 }
      await mock(page, world)
      await signedIn(page, IDP_RECORD_WITH_TRIP)
      await openAccountMenu(page)
      await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click()
      await expect(page.getByText('provider sign-out page')).toBeVisible()
      expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    })

    test('a return carrying the sign-out state in a tab that did not start it signs nobody in', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      await mock(page, world)
      await page.goto(`${PORTAL}/auth?kind=oidc&code=stolen&state=krateo-so-whatever`)
      await expect(page).toHaveURL(`${PORTAL}/login`)
      expect(world.providerCalls).toHaveLength(0)
      expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    })
  })

  test.describe('an authn without the provider part: today’s sign-out', () => {
    test('the provider’s own end-session page straight after POST /logout, and no call to /oidc/logout', async ({ page }) => {
      const world = newWorld([{ status: 200 }])
      await mock(page, world)
      await signedIn(page, IDP_RECORD)
      await openAccountMenu(page)
      await page.getByRole('button', { name: SIGN_OUT_BUTTON }).click()
      await expect(page.getByText('provider sign-out page')).toBeVisible()
      expect(world.idpSaw).toEqual(['provider own end-session page'])
      expect(world.providerCalls).toHaveLength(0)
      expect(world.logouts).toHaveLength(1)
    })
  })
})
