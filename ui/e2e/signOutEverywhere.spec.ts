/**
 * Signing out ends the session on every device: `POST /logout` with the person's own token, in a real browser against the built app.
 *
 * What the person sees follows what authn answered, and the sign-out itself always goes on locally:
 *   200            -> the sign-in page, nothing said
 *   404 / 401      -> the sign-in page, nothing said (an older authn, or nothing left to end)
 *   503 + Retry-After then 200 -> the same call is repeated once, and the sign-in page says nothing
 *   500 / no answer -> the sign-in page says, once, that this device is signed out and the others could not be confirmed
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
const BOB = { accessToken: 'bob-token', groups: [], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }

type LogoutAnswer = { headers?: Record<string, string>; status: number } | 'no-answer'

interface World {
  /** What POST /logout answers, in order; the last one repeats. */
  answers: LogoutAnswer[]
  /** Every call that reached /logout. */
  logouts: Array<{ authorization: string | undefined; method: string }>
}

const mock = async (page: Page, world: World) => {
  const context = page.context()
  await context.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await context.route('**/sp/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]),
    contentType: 'application/json',
  }))
  await context.route('**/sp/authn/logout', (route) => {
    const request = route.request()
    world.logouts.push({ authorization: request.headers().authorization, method: request.method() })
    const answer = world.answers[Math.min(world.logouts.length, world.answers.length) - 1]
    if (answer === 'no-answer') { return route.abort('failed') }

    return route.fulfill({ body: JSON.stringify({ ended: true }), contentType: 'application/json', headers: answer.headers, status: answer.status })
  })
}

const signedIn = async (page: Page) => {
  await page.addInitScript((session) => {
    if (window.localStorage.getItem('K_user') !== null || window.sessionStorage.getItem('seeded') !== null) { return }
    window.sessionStorage.setItem('seeded', '1')
    window.localStorage.setItem('K_user', JSON.stringify(session))
  }, BOB)
}

const shot = async (page: Page, name: string) => {
  if (SHOTS === '') { return }
  await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${WIDTH}.png` })
}

const signOutFromMenu = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^BB\b/ }).click()
  await page.getByRole('button', { name: /^(Sign out|Esci)$/ }).click()
  await expect(page.getByLabel(/Username|Nome utente/)).toBeVisible()
}

const SIGNED_OUT_HERE = /You’re signed out on this device|La sessione su questo dispositivo è chiusa/

test.describe('signing out ends the session everywhere', () => {
  test('200: the call carries the person’s own token, the sign-in page says nothing, nothing of the person stays', async ({ page }) => {
    const world: World = { answers: [{ status: 200 }], logouts: [] }
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toEqual([{ authorization: 'Bearer bob-token', method: 'POST' }])
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    await shot(page, 'sign-out-ended')
  })

  test('404 (an older authn without the route): the sign-out goes on locally and says nothing', async ({ page }) => {
    const world: World = { answers: [{ status: 404 }], logouts: [] }
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(1)
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
  })

  test('503 with Retry-After, then 200: the same call is repeated once and the page says nothing', async ({ page }) => {
    const world: World = { answers: [{ headers: { 'Retry-After': '1' }, status: 503 }, { status: 200 }], logouts: [] }
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(2)
    expect(world.logouts.every((call) => call.authorization === 'Bearer bob-token')).toBe(true)
    await expect(page.getByText(SIGNED_OUT_HERE)).toHaveCount(0)
  })

  test('503 twice: never a third call; the page says this device is signed out and the others could not be confirmed, once', async ({ page }) => {
    const world: World = { answers: [{ headers: { 'Retry-After': '1' }, status: 503 }], logouts: [] }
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
    const world: World = { answers: ['no-answer'], logouts: [] }
    await mock(page, world)
    await signedIn(page)
    await signOutFromMenu(page)
    expect(world.logouts).toHaveLength(1)
    await expect(page.getByText(SIGNED_OUT_HERE)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
  })

  test('another device ended this session: the next sign-in call is answered 401 SessionEnded and the page says it was just ended', async ({ page }) => {
    const world: World = { answers: [{ status: 200 }], logouts: [] }
    await mock(page, world)
    await page.context().route('**/sp/authn/basic/login', (route) => route.fulfill({
      body: JSON.stringify({ code: 401, details: { causes: [{ message: 'session ended', reason: 'SessionEnded' }] }, kind: 'Status', message: 'session ended', reason: 'Unauthorized', status: 'Failure' }),
      contentType: 'application/json',
      status: 401,
    }))
    await page.goto('/login')
    await page.getByLabel(/Username|Nome utente/).fill('bob')
    await page.getByLabel('Password').fill('pw')
    await page.getByRole('button', { name: /Sign in|Accedi/ }).first().click()
    await expect(page.getByText(/just been signed out|appena stata chiusa|Please sign in again|Accedi di nuovo/).first()).toBeVisible()
    await shot(page, 'session-just-ended')
    await expect(page).toHaveURL(`${PORTAL}/login`)
  })
})
