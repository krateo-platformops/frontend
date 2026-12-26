/**
 * The second round of a sign-in that asks for a second factor, in a real browser against the built app.
 *
 * authn answers `/oidc/login` with 403 SecondFactorRequired; the page then offers "Continue", which sends the browser to the strategy's
 * `extensions.secondFactorAuthCodeURL` with a state and a PKCE challenge of its own; the provider sends the browser back with a code, and that code is
 * exchanged at `/oidc/login` again (never at `/oidc/stepup`, which is the step-up of a session that is already open).
 *
 * Until now only the page's unit test (`Auth.secondFactor.test.tsx`) covered this, with the redirect stood in for. Here the provider is a
 * second ORIGIN (`https://idp.test`) that answers the authorization request with a real 302 back to the portal, so the browser really leaves,
 * really comes back, and the state, the challenge and the verifier travel the way they do for real.
 *
 * Every backend is mocked with `context.route`; nothing leaves the machine. Where the built app is served from (`E2E_PORT`), the language of the browser
 * (`E2E_LOCALE`), the window width (`E2E_WIDTH`) and a folder for one picture per page (`E2E_SHOTS`) come from the environment, so the same file
 * runs on any build and produces the pictures.
 */
import { createHash } from 'node:crypto'

import { expect, test, type Page, type Route } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const PORTAL = `http://localhost:${PORT}`
const IDP = 'https://idp.test'
const LOCALE = process.env.E2E_LOCALE ?? 'en-US'
const SHOTS = process.env.E2E_SHOTS ?? ''
const WIDTH = Number(process.env.E2E_WIDTH ?? 1240)

const WORDS: Record<string, { afterSetUp: string; again: RegExp; continue: string; step: string; title: RegExp }> = {
  'en-US': { afterSetUp: 'If you’ve just set up your code app, sign in with the next code it shows.', again: /Start the sign-in again/, continue: 'Continue', step: 'One more step', title: /Sign-in not completed/ },
  'it-IT': { afterSetUp: 'Se hai appena configurato l’app dei codici, accedi con il prossimo codice che mostra.', again: /Avvia di nuovo l’accesso/, continue: 'Continua', step: 'Un ultimo passaggio', title: /Accesso non completato/ },
}
const SAY = WORDS[LOCALE] ?? WORDS['en-US']
/** The session dialog is inside the shell, so it speaks the person’s saved language (Italian in this mock), not the browser’s. */
const ON_THIS_PAGE = /Sign in on this page instead|Accedi invece in questa pagina/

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
const USER_LOCALE_PATH = `/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system`
const BOB = { accessToken: 'bob-token', groups: [], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }

type Answer = 'ok' | 'rejected' | 'reworded' | 'second-factor'
type IdpAnswer = 'access_denied' | 'code' | 'login_required'

/** The body authn 0.88.0 prints for a refusal: a Status whose top-level reason is only "Forbidden"; the cause that counts is details.causes[0].reason. */
const status = (reason: string, code: number, message = reason) => ({
  apiVersion: 'v1', code, details: { causes: [{ message, reason }] }, kind: 'Status', message, reason: 'Forbidden', status: 'Failure',
})
const SECOND_FACTOR_MESSAGE = 'a second factor is required for this identity\'s groups and the sign-in did not prove one'

/** What the mock authn and the mock provider saw, and what they are to answer next. */
interface World {
  /** What /oidc/login answers, in order; the last one repeats. */
  answers: Answer[]
  /** The authorization requests that reached the provider, in order. */
  idp: URL[]
  /** What the provider answers to the authorization request of a second round; the first round always gets a code. */
  idpSecond: IdpAnswer
  /** Held second-round requests wait here, to be let go one by one. */
  held: Array<() => void>
  /** While true the provider holds every second-round request. */
  hold: boolean
  /** Every call of the sign-in exchange, in order. */
  logins: Array<{ code: string; path: string; verifier: string | null }>
  /** What the provider was asked to end, in order (the end-session address of the strategy). */
  endSession: URL[]
  /** Every call of /oidc/stepup: there must be none during a sign-in. */
  stepups: number
  /** The language the platform's `user-locale` read answers for the person: null = the read is not configured, '' = a read that holds no choice. */
  userLocale: 'en' | 'it' | '' | null
  /** Whether the strategy offers `secondFactorAuthCodeURL`. */
  withSecondFactor: boolean
}

const newWorld = (answers: Answer[], withSecondFactor = process.env.E2E_NO_SECOND_FACTOR !== '1'): World => ({
  answers, endSession: [], held: [], hold: false, idp: [], idpSecond: 'code', logins: [], stepups: 0, userLocale: 'it', withSecondFactor,
})

/** authn's own state is in both addresses, as it prints them; ours must REPLACE it. */
const AUTHN_STATE = 'the-state-authn-put-in-the-address'
const REDIRECT = encodeURIComponent(`${PORTAL}/auth?kind=oidc`)
const FIRST = `${IDP}/auth?client_id=portal&redirect_uri=${REDIRECT}&response_mode=query&response_type=code&scope=openid+email+profile&state=${AUTHN_STATE}`
// The second-factor address has acr_values and NO max_age (the step-up address has both).
const SECOND = `${IDP}/auth?acr_values=gold&client_id=portal&redirect_uri=${REDIRECT}&response_mode=query&response_type=code&scope=openid+email+profile&state=${AUTHN_STATE}`

const challengeOf = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url')

/** Hold (or stop holding) the provider's answer to every second-round request. */
const holdSecondRound = (world: World, value: boolean) => { world.hold = value }

/** From now on the exchange answers like this. */
const answerWith = (world: World, answers: Answer[]) => { world.answers = answers }

const isSecondRound = (url: URL): boolean => url.searchParams.has('acr_values')

const mock = async (page: Page, world: World) => {
  const context = page.context()
  await context.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp`, ...(world.userLocale === null ? {} : { USER_LOCALE: USER_LOCALE_PATH }) },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  let signedIn = false
  await context.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'bob-settings', namespace: 'krateo-system', orgDefault: '', personal: world.userLocale ?? '', state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]
    // The session the page was opened with ran out: the reads are refused until somebody signs in.
    if (route.request().headers().authorization === 'Bearer stale-token' && !signedIn) {
      return route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 })
    }

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await context.route('**/sp/authn/logout**', (route) => route.fulfill({ body: '{}', contentType: 'application/json' }))
  await context.route('**/sp/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([
      { kind: 'basic', name: 'basic', path: '/basic/login' },
      {
        extensions: { authCodeURL: FIRST, clientID: 'portal', endSessionURL: `${IDP}/logout`, redirectURL: `${PORTAL}/auth?kind=oidc`, ...(world.withSecondFactor ? { secondFactorAuthCodeURL: SECOND } : {}) },
        graphics: { backgroundColor: '#fff', displayName: 'Stub IdP', icon: 'fa-key', textColor: '#000' },
        kind: 'oidc',
        name: 'stub',
        path: '/oidc/login',
      },
    ]),
    contentType: 'application/json',
  }))
  await context.route('**/sp/authn/oidc/stepup**', (route) => {
    world.stepups += 1

    return route.fulfill({ body: JSON.stringify(status('not expected', 500)), contentType: 'application/json', status: 500 })
  })
  await context.route('**/sp/authn/oidc/login**', (route) => {
    const request = route.request()
    const headers = request.headers()
    world.logins.push({ code: headers['x-auth-code'] ?? '', path: new URL(request.url()).pathname, verifier: headers['x-code-verifier'] ?? null })
    const answer = world.answers[Math.min(world.logins.length, world.answers.length) - 1]
    if (answer === 'ok') {
      signedIn = true

      return route.fulfill({ body: JSON.stringify({ ...BOB, strategy: { kind: 'oidc', name: 'stub' } }), contentType: 'application/json' })
    }
    if (answer === 'reworded') {
      return route.fulfill({ body: JSON.stringify(status('SecondFactorRequired', 403, 'another wording of the same refusal')), contentType: 'application/json', status: 403 })
    }
    if (answer === 'rejected') {
      return route.fulfill({ body: JSON.stringify(status('AuthorizationCodeRejected', 403)), contentType: 'application/json', status: 403 })
    }

    return route.fulfill({ body: JSON.stringify(status('SecondFactorRequired', 403, SECOND_FACTOR_MESSAGE)), contentType: 'application/json', status: 403 })
  })
  await context.route(`${IDP}/logout**`, (route) => {
    const url = new URL(route.request().url())
    world.endSession.push(url)

    return route.fulfill({ headers: { location: url.searchParams.get('post_logout_redirect_uri') ?? `${PORTAL}/login` }, status: 302 })
  })
  await context.route(`${IDP}/auth**`, async (route: Route) => {
    const url = new URL(route.request().url())
    world.idp.push(url)
    const second = isSecondRound(url)
    if (second && world.hold) {
      await new Promise<void>((release) => { world.held.push(release) })
    }
    const back = new URL(`${PORTAL}/auth`)
    back.searchParams.set('kind', 'oidc')
    const answer: IdpAnswer = second ? world.idpSecond : 'code'
    if (answer === 'code') {
      back.searchParams.set('code', `code-${world.idp.length}`)
    } else {
      back.searchParams.set('error', answer)
    }
    back.searchParams.set('state', url.searchParams.get('state') ?? '')

    return route.fulfill({ headers: { location: back.toString() }, status: 302 })
  })
}

const shot = async (page: Page, name: string) => {
  if (SHOTS === '') { return }
  await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${WIDTH}.png` })
}

/** Everything the browser keeps for this site, as one text: nothing of a sign-in that did not finish may stay in it. */
const everythingStored = (page: Page): Promise<string> => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))

const leftovers = async (page: Page): Promise<string[]> => {
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])

  return keys.filter((key) => /^KrateoSL/.test(key))
}

/** The account button of the header: the initials, in either language. */
const ACCOUNT = { name: /^BB\b/ }

const signedInAsBob = async (page: Page) => {
  await expect(page.getByRole('button', ACCOUNT)).toBeVisible()
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username)).toBe('bob')
}

/** The state and the challenge of every authorization request are new each time, and the verifier of an exchange fits the challenge of its own round. */
const checkRounds = (world: World, rounds: number) => {
  expect(world.idp).toHaveLength(rounds)
  const states = world.idp.map((url) => url.searchParams.get('state'))
  const challenges = world.idp.map((url) => url.searchParams.get('code_challenge'))
  expect(new Set(states).size, 'a new state each round').toBe(rounds)
  expect(new Set(challenges).size, 'a new challenge each round').toBe(rounds)
  for (const url of world.idp) {
    expect(url.searchParams.get('state')).toMatch(/^(resume\.)?[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  }
  world.logins.forEach((login, index) => {
    expect(login.path, 'the sign-in exchange, never the step-up').toBe('/sp/authn/oidc/login')
    expect(login.verifier, 'a verifier travels').not.toBeNull()
    expect(challengeOf(login.verifier ?? ''), `the verifier of exchange ${index + 1} fits the challenge of its round`).toBe(challenges[index])
  })
  expect(world.stepups).toBe(0)
}

/** "Start the sign-in again" is a link on the plain failure page and a button on the outcome pages. */
const startAgain = (page: Page) => page.getByRole('link', { name: SAY.again }).or(page.getByRole('button', { name: SAY.again })).first()

const startWithProvider = async (page: Page, path = '/login') => {
  await page.goto(path)
  await page.getByRole('button', { name: 'Stub IdP' }).click()
}

test.describe('a sign-in that asks for a second factor', () => {
  test('1. with a code app: Continue goes to the second-factor address, the code is exchanged at the sign-in route, and the person is in', async ({ page }) => {
    const world = newWorld(['second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    await expect(page.getByText(SAY.step)).toBeVisible()
    await shot(page, 'one-more-step')
    expect(world.idp).toHaveLength(1)
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    expect(world.idp).toHaveLength(2)
    const [first, second] = world.idp
    expect(first.origin + first.pathname).toBe(`${IDP}/auth`)
    // Exactly the address /strategies served, with this round's own state and challenge added and nothing else changed.
    expect(second.origin + second.pathname).toBe(`${IDP}/auth`)
    expect(second.searchParams.get('acr_values')).toBe('gold')
    expect(second.searchParams.has('max_age'), 'max_age belongs to the step-up address, not to this one').toBe(false)
    expect(first.searchParams.has('acr_values')).toBe(false)
    for (const url of world.idp) {
      expect(url.search.match(/[?&]state=/g), 'state occurs exactly once').toHaveLength(1)
      expect(url.searchParams.get('state'), 'and it is ours, not authn’s').not.toBe(AUTHN_STATE)
    }
    const served = new URL(SECOND)
    for (const [key, value] of served.searchParams) {
      if (key !== 'state') { expect(second.searchParams.get(key), key).toBe(value) }
    }
    expect([...second.searchParams.keys()].sort()).toEqual([...served.searchParams.keys(), 'code_challenge', 'code_challenge_method'].sort())
    checkRounds(world, 2)
    expect(world.logins.map((login) => login.code)).toEqual(['code-1', 'code-2'])
    expect(await leftovers(page)).toEqual([])
    await shot(page, 'signed-in')
  })

  test('2. without a code app yet: the refusal after the set-up is one more step, once, with the next-code sentence; Continue goes to the same address and ends in', async ({ page }) => {
    const world = newWorld(['second-factor', 'second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.afterSetUp)).toBeVisible()
    await expect(page.getByText(SAY.step)).toBeVisible()
    await shot(page, 'second-403-one-more-step')
    // Not a circle: the page waits for the person.
    await page.waitForTimeout(1500)
    expect(world.idp).toHaveLength(2)
    expect(world.logins).toHaveLength(2)
    expect(await leftovers(page)).toEqual([])
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    checkRounds(world, 3)
    expect(await leftovers(page)).toEqual([])
  })

  test('2b. refused again after that one repeat: the page says sign-in not completed, waits, and starting again needs no password', async ({ page }) => {
    const world = newWorld(['second-factor', 'second-factor', 'second-factor', 'second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.afterSetUp)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.title)).toBeVisible()
    await shot(page, 'third-403-start-again')
    await page.waitForTimeout(1500)
    expect(world.idp).toHaveLength(3)
    expect(world.logins).toHaveLength(3)
    expect(await leftovers(page)).toEqual([])
    await startAgain(page).click()
    await expect(page).toHaveURL(`${PORTAL}/login`)
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await expect(page.getByText(SAY.step)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    checkRounds(world, 5)
    expect(await leftovers(page)).toEqual([])
  })

  test('3. signing out and in again goes through the second round the same way', async ({ page }) => {
    const world = newWorld(['second-factor', 'ok', 'second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    await page.getByRole('button', ACCOUNT).click()
    // The menu grows out of its corner while it opens: a click during that lands beside the button (see signOutEverywhere.spec.ts).
    await expect(page.locator('.ant-popover')).not.toHaveClass(/ant-zoom-big/)
    await page.getByRole('button', { name: /^(Sign out|Esci)$/ }).click()
    await expect(page.getByRole('button', { name: 'Stub IdP' })).toBeVisible()
    await shot(page, 'after-sign-out')
    // The entry advertises endSessionURL: signing out went to the provider's end-session address, once, and came back.
    expect(world.endSession).toHaveLength(1)
    expect(world.endSession[0].searchParams.get('client_id')).toBe('portal')
    expect(world.endSession[0].searchParams.get('post_logout_redirect_uri')).toContain(`${PORTAL}/login`)
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await expect(page.getByText(SAY.step)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    checkRounds(world, 4)
    expect(await leftovers(page)).toEqual([])
  })

  test('7. a person outside the list gets in at once and never sees the second round', async ({ page }) => {
    const world = newWorld(['ok'])
    await mock(page, world)
    await startWithProvider(page)
    await signedInAsBob(page)
    expect(world.idp).toHaveLength(1)
    expect(world.idp[0].searchParams.has('acr_values')).toBe(false)
    expect(world.logins).toHaveLength(1)
    await expect(page.getByText(SAY.step)).toHaveCount(0)
    expect(await leftovers(page)).toEqual([])
  })

  test('8. the refusal is read by its cause, not by its message: another wording changes nothing', async ({ page }) => {
    const world = newWorld(['reworded', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    await expect(page.getByText(SAY.step)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    checkRounds(world, 2)
  })

  test('9. the language: the sign-in pages follow the browser, the shell follows the person’s saved choice', async ({ page }) => {
    const world = newWorld(['second-factor', 'ok'])
    world.userLocale = 'it'
    await mock(page, world)
    await startWithProvider(page)
    await page.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(page)
    await expect(page.getByRole('button', { name: /^Cerca o vai a/ })).toBeVisible()
    await expect(page.getByText('Search or jump to…')).toHaveCount(0)
    await shot(page, 'shell-language-saved-italian')
  })

  for (const refusal of ['access_denied', 'login_required'] as const) {
    test(`4. the second round refused at the provider (${refusal}): a clear page with a way on, nothing kept, and the way on works`, async ({ page }) => {
      const world = newWorld(['second-factor', 'second-factor', 'ok'])
      world.idpSecond = refusal
      await mock(page, world)
      await startWithProvider(page)
      await page.getByRole('button', { name: SAY.continue }).click()
      await expect(page).toHaveURL(new RegExp(`error=${refusal}`))
      await expect(page.getByText(SAY.title)).toBeVisible()
      await shot(page, `second-round-${refusal}`)
      await page.waitForTimeout(1500)
      expect(world.idp, 'no second request: not a circle').toHaveLength(2)
      expect(world.logins, 'the refused return exchanged nothing').toHaveLength(1)
      expect(await leftovers(page)).toEqual([])
      expect(await everythingStored(page)).not.toContain('bob')
      await expect(startAgain(page)).toBeVisible()
      await startAgain(page).click()
      await expect(page).toHaveURL(`${PORTAL}/login`)
      world.idpSecond = 'code'
      await page.getByRole('button', { name: 'Stub IdP' }).click()
      await page.getByRole('button', { name: SAY.continue }).click()
      await signedInAsBob(page)
    })
  }

  test('5a. two tabs both at Continue: each ends on a page with a way on, and one of them signs in; never a circle', async ({ context, page }) => {
    const world = newWorld(['second-factor'])
    await mock(page, world)
    await startWithProvider(page)
    await expect(page.getByText(SAY.step)).toBeVisible()
    const other = await context.newPage()
    await startWithProvider(other)
    await expect(other.getByText(SAY.step)).toBeVisible()
    // Both go to the provider; neither is let back yet, so the second one's state is the one the browser keeps.
    holdSecondRound(world, true)
    await page.getByRole('button', { name: SAY.continue }).click({ noWaitAfter: true })
    await other.getByRole('button', { name: SAY.continue }).click({ noWaitAfter: true })
    await expect.poll(() => world.held.length).toBe(2)
    holdSecondRound(world, false)
    world.held[0]()
    await expect(page.getByText(SAY.step).or(page.getByText(SAY.title))).toBeVisible()
    await shot(page, 'two-tabs-first-tab-back')
    world.held[1]()
    await expect(other.getByText(SAY.step).or(other.getByText(SAY.title))).toBeVisible()
    await shot(other, 'two-tabs-second-tab-back')
    await page.waitForTimeout(1500)
    expect(world.idp.length, 'bounded: every request was asked for by a page or by one automatic restart').toBeLessThanOrEqual(6)
    const count = world.idp.length
    // Whichever page is on Continue can finish the sign-in.
    const target = (await page.getByRole('button', { name: SAY.continue }).count()) > 0 ? page : other
    answerWith(world, ['ok'])
    await target.getByRole('button', { name: SAY.continue }).click()
    await signedInAsBob(target)
    expect(world.idp.length).toBe(count + 1)
  })

  test('5b. back after a long pause, the stored state gone: a clear page, no circle, a way on', async ({ context, page }) => {
    const world = newWorld(['second-factor', 'second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page)
    holdSecondRound(world, true)
    await page.getByRole('button', { name: SAY.continue }).click({ noWaitAfter: true })
    await expect.poll(() => world.held.length).toBe(1)
    // The pause: what the browser kept of the sign-in is gone by the time the provider answers.
    const other = await context.newPage()
    await other.goto(`${PORTAL}/login`)
    await other.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await other.close()
    holdSecondRound(world, false)
    world.held[0]()
    await expect(page.getByText(SAY.title).or(page.getByText(SAY.step))).toBeVisible()
    await shot(page, 'long-pause-state-gone')
    await page.waitForTimeout(1500)
    expect(world.idp.length, 'at most one automatic start after the lost state').toBeLessThanOrEqual(3)
    expect(await leftovers(page).then((keys) => keys.filter((key) => key !== 'KrateoSL' && key !== 'KrateoSLAuto' && key !== 'KrateoSLV'))).toEqual([])
  })

  test('5c. back after a long pause, the code spent at authn: a clear page with a way on, nothing kept', async ({ page }) => {
    const world = newWorld(['second-factor', 'rejected'])
    await mock(page, world)
    await startWithProvider(page)
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.title)).toBeVisible()
    await shot(page, 'long-pause-code-spent')
    await page.waitForTimeout(1500)
    expect(world.idp).toHaveLength(2)
    expect(await leftovers(page)).toEqual([])
    await expect(startAgain(page)).toBeVisible()
  })

  test('6. the page somebody wanted to open is where they land: the window over it signs in in a small window, which cannot do the second step, so the page does', async ({ page }) => {
    const world = newWorld(['second-factor', 'second-factor', 'ok'])
    await mock(page, world)
    await page.addInitScript(() => {
      if (window.localStorage.getItem('K_user') !== null || window.sessionStorage.getItem('seeded') !== null) { return }
      window.sessionStorage.setItem('seeded', '1')
      window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'stale-token', groups: [], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }))
    })
    await page.goto('/profile')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const opened = page.waitForEvent('popup')
    await dialog.getByRole('button', { name: 'Stub IdP' }).click()
    await opened
    // The small window came back with a code and authn asked for a second factor: the dialog says it cannot be done in the window.
    await expect(dialog.getByRole('button', { name: ON_THIS_PAGE })).toBeVisible()
    await shot(page, 'window-second-step')
    await dialog.getByRole('button', { name: ON_THIS_PAGE }).click()
    await expect(page.getByText(SAY.step)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await signedInAsBob(page)
    checkRounds(world, 3)
  })

  test('6b. the page somebody wanted to open survives a second 403, the one repeat and starting again', async ({ page }) => {
    const world = newWorld(['second-factor', 'second-factor', 'second-factor', 'second-factor', 'second-factor', 'ok'])
    await mock(page, world)
    await page.addInitScript(() => {
      if (window.localStorage.getItem('K_user') !== null || window.sessionStorage.getItem('seeded') !== null) { return }
      window.sessionStorage.setItem('seeded', '1')
      window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'stale-token', groups: [], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }))
    })
    await page.goto('/profile')
    const dialog = page.getByRole('dialog')
    const opened = page.waitForEvent('popup')
    await dialog.getByRole('button', { name: 'Stub IdP' }).click()
    await opened
    await dialog.getByRole('button', { name: ON_THIS_PAGE }).click()
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.afterSetUp)).toBeVisible()
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page.getByText(SAY.title)).toBeVisible()
    await startAgain(page).click()
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await signedInAsBob(page)
    expect(await leftovers(page)).toEqual([])
    expect(await page.evaluate(() => [localStorage.getItem('K_sessionResumeNext'), localStorage.getItem('K_sessionResumeNextFor')])).toEqual([null, null])
  })

  test('6c. the forgotten ?next=: /login?next=/profile with a provider lands on /profile, and the page wanted is spent', async ({ page }) => {
    const world = newWorld(['second-factor', 'ok'])
    await mock(page, world)
    await startWithProvider(page, `/login?next=${encodeURIComponent('/profile')}`)
    await page.getByRole('button', { name: SAY.continue }).click()
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await signedInAsBob(page)
    expect(await page.evaluate(() => [localStorage.getItem('K_sessionResumeNext'), localStorage.getItem('K_sessionResumeNextFor')])).toEqual([null, null])
  })

  test('6d. the same without a page wanted, or with an address of another site, lands on the start page', async ({ page }) => {
    const world = newWorld(['ok'])
    await mock(page, world)
    await startWithProvider(page, `/login?next=${encodeURIComponent('https://evil.test/x')}`)
    await signedInAsBob(page)
    await expect(page).toHaveURL(`${PORTAL}/`)
    await expect(page.getByText('The orders page')).toBeVisible()
  })
})
