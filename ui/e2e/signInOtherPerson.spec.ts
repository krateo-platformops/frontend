/**
 * Another person signs in on a browser that still holds the earlier person's page: they land on the address they were going to, as
 * themselves, with nothing of the earlier person left. No reload is replaced here: this is the real page loading.
 *
 * The fault this pins: `writeSignIn` reloaded the tab by itself when the tab belonged to another person, and that reload won over the
 * navigation to the target that came right after it. B signed in with a password and saw the empty sign-in form again; with a provider B
 * landed on /auth without a code ("sign-in failed") although signed in.
 *
 * Every backend is mocked with `page.route`; nothing leaves the machine. A's session is "expired" the way it is for real: the stored
 * token is refused by the widget reads.
 */
import { expect, test, type Page } from '@playwright/test'

const PORTAL = 'http://localhost:4174'
const IDP = 'https://idp.test'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  orders: widget('Paragraph', 'orders', { text: 'The orders page' }),
}
const session = (username: string, displayName: string) => ({ accessToken: `${username}-token`, groups: [], user: { avatarURL: '', displayName, username } })
const ADA = session('ada', 'Ada Lovelace')
const BOB = session('bob', 'Bob Builder')

/** Ada is the person the tab was opened with: her session, and something of hers that is not the session. Seeded once, on the first load only. */
const seedAda = async (page: Page, options: { resumeNext?: string } = {}) => {
  await page.addInitScript(({ ada, next }) => {
    if (window.localStorage.getItem('K_user') !== null) { return }
    window.localStorage.setItem('K_user', JSON.stringify(ada))
    window.localStorage.setItem('krateo.recent-pages', 'ADA-ONLY-DATA')
    window.sessionStorage.setItem('krateo.ada-tab-note', 'ADA-ONLY-DATA')
    if (next) { window.localStorage.setItem('K_sessionResumeNext', next) }
  }, { ada: ADA, next: options.resumeNext })
}

const mockBackend = async (page: Page, signsInAs: () => typeof ADA) => {
  // The context, not the page: the sign-in window is a second page of the same browser and answers from the same mocks.
  const router = page.context()
  // Ada's token has run out until she signs in again (a new token of hers is the same string here, so signing in lifts the refusal).
  let adaRefused = true
  await router.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await router.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await router.route('**/sp/call**', (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name') ?? ''
    // A's token is the one that "ran out": the same read answers 200 for anyone else.
    if (adaRefused && route.request().headers().authorization === `Bearer ${ADA.accessToken}` && (name === 'orders' || name === 'app-shell')) {
      return route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 })
    }
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await router.route('**/sp/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([
      { kind: 'basic', name: 'basic', path: '/basic/login' },
      {
        extensions: {
          authCodeURL: `${IDP}/auth?client_id=krateo-portal&response_type=code&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&state=x`,
          redirectURL: `${PORTAL}/auth?kind=oidc`,
        },
        graphics: { backgroundColor: '#fff', displayName: 'Stub IdP', icon: 'fa-key', textColor: '#000' },
        kind: 'oidc',
        name: 'stub',
        path: '/oidc/login',
      },
    ]),
    contentType: 'application/json',
  }))
  await router.route('**/sp/authn/basic/login', (route) => route.fulfill({ body: JSON.stringify(signsInAs()), contentType: 'application/json' }).then(() => { adaRefused = false }))
  await router.route('**/sp/authn/oidc/login**', (route) => route.fulfill({ body: JSON.stringify({ ...signsInAs(), strategy: { kind: 'oidc', name: 'stub' } }), contentType: 'application/json' }))
  await router.route(`${IDP}/auth**`, (route) => {
    const url = new URL(route.request().url())
    const back = new URL(`${PORTAL}/auth`)
    back.searchParams.set('kind', 'oidc')
    back.searchParams.set('code', 'the-code')
    back.searchParams.set('state', url.searchParams.get('state') ?? '')

    return route.fulfill({ headers: { location: back.toString() }, status: 302 })
  })
}

/** Everything the browser keeps for this site, as one text. */
const everythingStored = (page: Page): Promise<string> => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))

const markPage = (page: Page) => page.evaluate(() => { (window as unknown as { pageMark?: string }).pageMark = 'this page, not loaded again' })
const pageMark = (page: Page) => page.evaluate(() => (window as unknown as { pageMark?: string }).pageMark ?? null)

test.describe('another person signs in over the earlier one', () => {
  test('password, ?next=: B lands on the address they were going to, as B, with nothing of A', async ({ page }) => {
    await mockBackend(page, () => BOB)
    await seedAda(page)
    await page.goto('/login?next=%2Fprofile')
    await page.getByLabel('Username').fill('bob')
    await page.getByLabel('Password').fill('pw')
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await expect(page.getByRole('button', { name: 'BB Account menu' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0)
    expect(await everythingStored(page)).not.toContain('ADA-ONLY-DATA')
    expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username)).toBe('bob')
  })

  test('provider, from the sign-in page: B is signed in as B and lands on the start page, never on a failed sign-in', async ({ page }) => {
    await mockBackend(page, () => BOB)
    await seedAda(page)
    await page.goto('/login')
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await expect(page.getByRole('button', { name: 'BB Account menu' })).toBeVisible()
    await expect(page).not.toHaveURL(/\/auth/)
    await expect(page.getByText(/sign-in (failed|unavailable)/i)).toHaveCount(0)
    expect(await everythingStored(page)).not.toContain('ADA-ONLY-DATA')
    expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username)).toBe('bob')
  })

  test('provider, in the window over /profile: B lands on /profile as B, with nothing of A', async ({ page }) => {
    await mockBackend(page, () => BOB)
    await seedAda(page)
    await page.goto('/profile')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // The dialog signs in in a small window of its own; the window goes to the provider, comes back with the code and closes.
    const opened = page.waitForEvent('popup')
    await dialog.getByRole('button', { name: 'Stub IdP' }).click()
    await opened
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await expect(page.getByRole('button', { name: 'BB Account menu' })).toBeVisible()
    await expect(page.getByText(/sign-in (failed|unavailable)/i)).toHaveCount(0)
    expect(await everythingStored(page)).not.toContain('ADA-ONLY-DATA')
    expect(await page.evaluate(() => localStorage.getItem('K_sessionResumeNext'))).toBeNull()
  })

  test('the window over the page: B signs in there, the page is loaded again as B, on the same address, with nothing of A', async ({ page }) => {
    await mockBackend(page, () => BOB)
    await seedAda(page)
    await page.goto('/')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await markPage(page)
    await dialog.getByLabel('Password').fill('pw')
    const loadedAgain = page.waitForEvent('load')
    await dialog.getByRole('button', { name: /sign in/i }).click()
    await loadedAgain
    expect(await pageMark(page)).toBeNull()
    await expect(page).toHaveURL(`${PORTAL}/`)
    await expect(page.getByText('The orders page')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await everythingStored(page)).not.toContain('ADA-ONLY-DATA')
    expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username)).toBe('bob')
  })
})

test.describe('the same person signs in again: the page is not loaded again', () => {
  test('password, ?next=: A lands on the target by the router', async ({ page }) => {
    await mockBackend(page, () => ADA)
    await seedAda(page)
    await page.goto('/login?next=%2Fprofile')
    await markPage(page)
    await page.getByLabel('Username').fill('ada')
    await page.getByLabel('Password').fill('pw')
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page).toHaveURL(`${PORTAL}/profile`)
    await expect(page.getByRole('button', { name: 'AL Account menu' })).toBeVisible()
    expect(await pageMark(page)).toBe('this page, not loaded again')
    // Her own things stay: it is still her.
    expect(await everythingStored(page)).toContain('ADA-ONLY-DATA')
  })

  test('the window over the page: A signs in again, the page stays as it is', async ({ page }) => {
    await mockBackend(page, () => ADA)
    await seedAda(page)
    await page.goto('/')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await markPage(page)
    await dialog.getByLabel('Password').fill('pw')
    await dialog.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await pageMark(page)).toBe('this page, not loaded again')
  })
})
