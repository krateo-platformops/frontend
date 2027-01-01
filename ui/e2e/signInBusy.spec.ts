/**
 * The sign-in service is busy (503, reason SignInLimitReached or SignerTimeout, with a Retry-After), in a real browser against the built app:
 * the password form, the way back from an identity provider, and the step-up (in its window, and on the full page).
 *
 * The sign-in service is on ANOTHER ORIGIN than the portal, as on a platform with two addresses, so the Retry-After is read the way a browser
 * lets a page read it: only when the answer exposes it (`Access-Control-Expose-Headers`). Where it does not, no wait is known, and
 * "Try again" is active at once. The random part of the wait is fixed to nothing, so the waits here are exactly what the service named.
 *
 * Everything is mocked with `context.route`; nothing leaves the machine. `E2E_SHOTS=<dir>` saves a picture of each state (in every language,
 * width and theme); without it the pictures' tests only check that nothing is wider than the screen.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const PORTAL = `http://localhost:${process.env.E2E_PORT ?? '4174'}`
const AUTHN = 'https://authn.test'
const IDP = 'https://idp.test'
const SHOTS = process.env.E2E_SHOTS ?? ''
const RAW = 'raw text of the service'

const api = 'widgets.templates.krateo.io/v1beta1'
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=buttons&apiVersion=${api}&name=approve&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  approve: widget('Button', 'approve', {
    actions: { rest: [{ id: 'approve', payload: { spec: { approved: true } }, resourceRefId: 'patch-request', type: 'rest' }] },
    clickActionId: 'approve',
    label: 'Approve r1',
  }, [{ allowed: true, id: 'patch-request', path: '/call?apiVersion=demo.example.io/v1&resource=requests&name=r1&namespace=krateo-system', payload: {}, verb: 'PATCH' }]),
  'krateo-gated-actions': { apiVersion: 'v1', data: { 'actions.json': JSON.stringify([{ acr: 'gold', capability: 'demo.approve', label: 'Approving a request', match: { group: 'demo.example.io', resource: 'requests', verbs: ['patch'] } }]) }, kind: 'ConfigMap', metadata: { name: 'krateo-gated-actions', namespace: 'krateo-system' } },
}

type Answer = 'ok' | 'SignerTimeout' | 'SignInLimitReached'
interface World {
  /** What the sign-in service answers, in order; the last one repeats. */
  answers: Answer[]
  /** Whether the answer lets a page of another origin read its Retry-After. */
  exposes: boolean
  /** The Retry-After, or none. */
  retryAfter: string | null
  /** The sign-ins and step-ups that reached the service: the code, or nothing for a password. */
  calls: { code: string; path: string }[]
  /** The authorization requests that reached the provider. */
  idp: URL[]
  /** The signed-in person's own language (the sign-in pages follow the browser's). */
  lang: 'en' | 'it'
  /** The writes of the gated action that reached the platform. */
  writes: number
}
const newWorld = (answers: Answer[], over: Partial<World> = {}): World => ({ answers, calls: [], exposes: true, idp: [], lang: 'en', retryAfter: '3', writes: 0, ...over })

/** A step-up token of `ada`, unsigned: the portal only reads it. */
const stepUpToken = () => {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part({ exp: Math.floor(Date.now() / 1000) + 900, groups: ['krateo:loa:2'], username: 'ada' })}.sig`
}
const ADA = { accessToken: 'synthetic-token', groups: [], strategy: { kind: 'oidc', name: 'stub' }, user: { avatarURL: '', displayName: 'Ada Stone', username: 'ada' } }

const mock = async (context: BrowserContext, world: World) => {
  await context.addInitScript(() => { Math.random = () => 0 })
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: AUTHN, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT: `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`, PROVENANCE_ENABLED: 'false', SNOWPLOW_API_BASE_URL: `${PORTAL}/sp`, USER_LOCALE: '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system' },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'PATCH' && url.searchParams.get('resource') === 'requests') {
      world.writes += 1
      return route.fulfill({ body: '{}', contentType: 'application/json' })
    }
    const name = url.searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ json: { status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: world.lang, state: 'ready' } } })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  const cors = { 'Access-Control-Allow-Headers': '*, Authorization', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Origin': '*' }
  await context.route(`${AUTHN}/**`, (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.method() === 'OPTIONS') { return route.fulfill({ headers: cors, status: 204 }) }
    if (pathname === '/strategies') {
      const address = `${IDP}/auth?client_id=portal&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&response_type=code`
      return route.fulfill({
        headers: cors,
        json: [
          { kind: 'basic', name: 'basic', path: '/basic/login' },
          { extensions: { authCodeURL: address, redirectURL: `${PORTAL}/auth?kind=oidc`, stepUpAcrValues: 'gold', stepUpAuthCodeURL: `${address}&acr_values=gold`, stepUpPath: '/oidc/stepup' }, graphics: { backgroundColor: '#fff', displayName: 'Stub IdP', icon: 'fa-key', textColor: '#000' }, kind: 'oidc', name: 'stub', path: '/oidc/login' },
        ],
      })
    }
    if (!/^\/(basic\/login|oidc\/login|oidc\/stepup)$/.test(pathname)) { return route.fulfill({ headers: cors, json: { message: 'not found' }, status: 404 }) }
    world.calls.push({ code: request.headers()['x-auth-code'] ?? '', path: pathname })
    const answer = world.answers[Math.min(world.calls.length, world.answers.length) - 1]
    if (answer === 'ok') { return route.fulfill({ headers: cors, json: pathname === '/oidc/stepup' ? { accessToken: stepUpToken() } : ADA }) }
    return route.fulfill({
      headers: { ...cors, ...(world.exposes ? { 'Access-Control-Expose-Headers': 'Link, Retry-After' } : {}), ...(world.retryAfter === null ? {} : { 'Retry-After': world.retryAfter }) },
      json: { apiVersion: 'v1', code: 503, details: { causes: [{ message: RAW, reason: answer }] }, kind: 'Status', message: RAW, reason: 'ServiceUnavailable', status: 'Failure' },
      status: 503,
    })
  })
  await context.route(`${IDP}/**`, (route) => {
    const url = new URL(route.request().url())
    world.idp.push(url)
    return route.fulfill({ headers: { location: `${PORTAL}/auth?kind=oidc&code=code-${world.idp.length}&state=${encodeURIComponent(url.searchParams.get('state') ?? '')}` }, status: 302 })
  })
}

const SAY = {
  en: {
    approve: 'Approve r1', limit: 'Too many people are signing in right now. Try again in a few seconds.', password: 'Password', signIn: 'Sign in', timeout: 'The platform couldn’t finish your sign-in in time. It’s not because of anything you did. Try again in a few seconds.', tryAgain: 'Try again', username: 'Username', verify: 'Verify', wait: /You can try again in \d+ seconds?\./,
  },
  it: {
    approve: 'Approve r1', limit: 'In questo momento stanno accedendo troppe persone. Riprova tra qualche secondo.', password: 'Password', signIn: 'Accedi', timeout: 'La piattaforma non è riuscita a completare il tuo accesso in tempo. Non dipende da te. Riprova tra qualche secondo.', tryAgain: 'Riprova', username: 'Nome utente', verify: 'Verifica', wait: /Potrai riprovare tra \d+ second[oi]\./,
  },
}
type Words = typeof SAY.en

const tryAgain = (page: Page, say: Words = SAY.en) => page.getByRole('button', { exact: true, name: say.tryAgain })

const typePassword = async (page: Page, say: Words = SAY.en) => {
  await page.goto('/login?next=%2Forders')
  await page.getByLabel(say.username, { exact: true }).fill('ada')
  await page.getByLabel(say.password, { exact: true }).fill('synthetic')
  await page.getByRole('button', { exact: true, name: say.signIn }).click()
}
const startWithProvider = async (page: Page) => {
  await page.goto('/login?next=%2Forders')
  await page.getByRole('button', { name: 'Stub IdP' }).click()
}
const openSignedIn = async (page: Page, say: Words = SAY.en) => {
  await page.addInitScript((user) => { localStorage.setItem('K_user', JSON.stringify(user)) }, ADA)
  await page.goto('/')
  await page.getByRole('button', { name: say.approve }).click()
  await page.getByRole('dialog').getByRole('button', { exact: true, name: say.verify }).click()
}

/** Locked with its reason, for no less than the service named; then active, with nothing sent in the meantime. */
const locksThenFrees = async (page: Page, world: World) => {
  const calls = world.calls.length
  await expect(tryAgain(page)).toBeDisabled()
  await expect(page.getByText(SAY.en.wait)).toBeVisible()
  const from = Date.now()
  await expect(tryAgain(page)).toBeEnabled({ timeout: 8000 })
  expect(Date.now() - from, 'the wait the service named, less what passed before it was looked at').toBeGreaterThan(1500)
  await expect(page.getByText(SAY.en.wait)).toHaveCount(0)
  await page.waitForTimeout(1000)
  expect(world.calls, 'nothing is sent by itself').toHaveLength(calls)
  await expect(page.getByText(RAW)).toHaveCount(0)
}

test('password form: the username stays, the password does not, and Try again lands on the page that was wanted', async ({ context, page }) => {
  const world = newWorld(['SignInLimitReached', 'ok'])
  await mock(context, world)
  await typePassword(page)
  await expect(page.getByText(SAY.en.limit)).toBeVisible()
  await expect(page.getByLabel('Username')).toHaveValue('ada')
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused()
  // Enter during the wait sends nothing either.
  await page.getByLabel('Password', { exact: true }).fill('synthetic')
  await page.keyboard.press('Enter')
  await locksThenFrees(page, world)
  await tryAgain(page).click()
  await expect(page).toHaveURL(`${PORTAL}/orders`)
  expect(world.calls).toHaveLength(2)
})

test('provider: Try again starts from the beginning with a new code, and lands on the page that was wanted', async ({ context, page }) => {
  const world = newWorld(['SignerTimeout', 'ok'])
  await mock(context, world)
  await startWithProvider(page)
  await expect(page.getByText(SAY.en.timeout)).toBeVisible()
  await locksThenFrees(page, world)
  expect(world.idp).toHaveLength(1)
  await tryAgain(page).click()
  await expect(page).toHaveURL(`${PORTAL}/orders`)
  expect(world.idp).toHaveLength(2)
  expect(world.idp[0].searchParams.get('state')).not.toBe(world.idp[1].searchParams.get('state'))
  expect(world.calls.map(({ code }) => code), 'each code once').toEqual(['code-1', 'code-2'])
})

test('step-up in its window: the dialog stays, and after a later success the action runs exactly once', async ({ context, page }) => {
  const world = newWorld(['SignInLimitReached', 'ok'])
  await mock(context, world)
  await openSignedIn(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(SAY.en.limit)).toBeVisible()
  await locksThenFrees(page, world)
  expect(world.writes).toBe(0)
  await tryAgain(page).click()
  await expect(dialog.getByText(/Verified as/)).toBeVisible()
  expect(world.writes, 'the person’s click sends, not the verification').toBe(0)
  await dialog.locator('.ant-btn-primary').click()
  await expect.poll(() => world.writes).toBe(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForTimeout(1000)
  expect(world.writes).toBe(1)
  expect(world.calls.map(({ code, path }) => `${path} ${code}`)).toEqual(['/oidc/stepup code-1', '/oidc/stepup code-2'])
})

test('step-up on the full page: the action waits through the busy answer, reopens after the success, and runs exactly once', async ({ context, page }) => {
  const world = newWorld(['SignInLimitReached', 'ok'])
  await mock(context, world)
  await page.addInitScript(() => { window.open = () => null })
  await openSignedIn(page)
  await page.getByTestId('step-up-full-page').click()
  await expect(page.getByRole('dialog').getByText(SAY.en.limit)).toBeVisible()
  await locksThenFrees(page, world)
  await tryAgain(page).click()
  await expect(page.getByRole('dialog').getByText(/Verified as/)).toBeVisible()
  expect(world.writes).toBe(0)
  await page.getByRole('dialog').locator('.ant-btn-primary').click()
  await expect.poll(() => world.writes).toBe(1)
  await page.waitForTimeout(1000)
  expect(world.writes).toBe(1)
})

for (const [name, over] of [['no Retry-After', { retryAfter: null }], ['a Retry-After the browser may not read', { exposes: false }]] as const) {
  test(`${name}: Try again is active at once`, async ({ context, page }) => {
    const world = newWorld(['SignInLimitReached'], over)
    await mock(context, world)
    await typePassword(page)
    await expect(page.getByText(SAY.en.limit)).toBeVisible()
    await expect(tryAgain(page)).toBeEnabled({ timeout: 1000 })
    await expect(page.getByText(SAY.en.wait)).toHaveCount(0)
  })
}

/** The dialog has finished opening and the button's colours have finished changing: before that, a size or a picture shows neither state. */
const settled = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations()
  .filter((animation) => animation.playState !== 'finished' && animation.effect?.getComputedTiming().endTime !== Infinity).length), 'animations still running').toBe(0)

const LANGUAGES = [['en', 'en-US'], ['it', 'it-IT']] as const
for (const [lang, locale] of LANGUAGES) {
  for (const width of [1240, 390]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test.describe(`${lang} · ${width} · ${colorScheme}`, () => {
        test.use({ colorScheme, locale, viewport: { height: 860, width } })
        const say: Words = SAY[lang]

        const states = async (page: Page, name: string, sentence: string) => {
          await expect(page.getByText(sentence)).toBeVisible()
          await expect(page.getByText(say.wait)).toBeVisible()
          await expect(tryAgain(page, say)).toBeDisabled()
          await page.mouse.move(0, 0)
          await settled(page)
          await expect(tryAgain(page, say)).toBeDisabled()
          const button = await tryAgain(page, say).boundingBox()
          if (SHOTS) { await page.screenshot({ path: `${SHOTS}/${name}-locked-${lang}-${width}-${colorScheme}.png` }) }
          expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'nothing wider than the screen').toBeLessThanOrEqual(0)
          await expect(tryAgain(page, say)).toBeEnabled({ timeout: 30_000 })
          await settled(page)
          expect(await tryAgain(page, say).boundingBox(), 'the button does not move when it becomes active').toEqual(button)
          if (SHOTS) { await page.screenshot({ path: `${SHOTS}/${name}-active-${lang}-${width}-${colorScheme}.png` }) }
        }

        test('password form', async ({ context, page }) => {
          // Long enough that the wait cannot run out before the locked button is looked at, on a slow machine too.
          test.setTimeout(90_000)
          await mock(context, newWorld(['SignInLimitReached'], { retryAfter: '20' }))
          await typePassword(page, say)
          await states(page, 'password', say.limit)
        })
        test('back from the provider', async ({ context, page }) => {
          await mock(context, newWorld(['SignerTimeout']))
          await startWithProvider(page)
          await states(page, 'provider', say.timeout)
        })
        test('step-up dialog', async ({ context, page }) => {
          await mock(context, newWorld(['SignInLimitReached'], { lang }))
          await openSignedIn(page, say)
          await states(page, 'stepup', say.limit)
        })
      })
    }
  }
}
