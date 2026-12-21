/**
 * A sign-in service that accepts the connection and never answers.
 *
 * The built login page must say, after a few seconds, that it is still waiting, and after the limit show the
 * failure it has for an unreachable service. The clock is Playwright's, so the 30 s limit takes no real time.
 * Every backend is mocked with `page.route`; with `SIGN_IN_SHOTS=<dir>` each state is also written as a PNG.
 */
import { expect, test, type Page } from '@playwright/test'

const BASE = 'http://localhost:4174/sp'

const shot = async (page: Page, name: string) => {
  if (process.env.SIGN_IN_SHOTS) { await page.screenshot({ path: `${process.env.SIGN_IN_SHOTS}/${name}.png` }) }
}

const mock = async (page: Page, strategies: 'never' | 'basic') => {
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${BASE}/authn`, EVENTS_API_BASE_URL: `${BASE}/events`, EVENTS_PUSH_API_BASE_URL: `${BASE}/events`, INIT: '/call?resource=layouts&name=app-shell&namespace=krateo-system', SNOWPLOW_API_BASE_URL: BASE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  // A request that never ends: the route is left open and nothing is ever fulfilled.
  await page.route('**/authn/strategies', (route) => (strategies === 'never'
    ? undefined
    : route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' })))
  await page.route('**/authn/basic/login', () => undefined)
}

test('a strategies read that never ends says it is still waiting, then fails with a way to try again', async ({ page }) => {
  await page.clock.install()
  await mock(page, 'never')
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.clock.runFor(1000)
  await expect(page.getByText(/isn’t answering yet/)).toHaveCount(0)

  await page.clock.runFor(5000)
  await expect(page.getByText('The sign-in service isn’t answering yet. Still waiting…')).toBeVisible()
  await shot(page, 'strategies-waiting')

  await page.clock.runFor(30000)
  await expect(page.getByText(/sign-in service did not answer just now/)).toBeVisible()
  await expect(page.getByText(/isn’t answering yet/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Start the sign-in again' })).toBeVisible()
  await shot(page, 'strategies-failed')
})

test('a credential sign-in that never ends says it is still waiting, then fails', async ({ page }) => {
  await page.clock.install()
  await mock(page, 'basic')
  await page.goto('/login')
  await page.getByLabel('Username').fill('ada')
  await page.getByLabel('Password').fill('pw')
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.clock.runFor(5500)
  await expect(page.getByText('The sign-in service isn’t answering yet. Still waiting…')).toBeVisible()
  await shot(page, 'credentials-waiting')

  await page.clock.runFor(30000)
  await expect(page.getByText(/could not check your credentials/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start the sign-in again' })).toBeVisible()
  await shot(page, 'credentials-failed')
})

test('a callback whose code exchange never ends says it is still waiting, then offers to start again from the login page', async ({ page }) => {
  await page.clock.install()
  await mock(page, 'basic')
  await page.route('**/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([{ extensions: { authCodeURL: 'https://idp.test/authorize', redirectURL: 'http://localhost:4174/auth' }, kind: 'oidc', name: 'github', path: '/oidc/github' }]),
    contentType: 'application/json',
  }))
  await page.route('**/authn/oidc/github**', () => undefined)
  await page.addInitScript(() => { window.localStorage.setItem('KrateoSL', 'the-state') })
  await page.goto('/auth?code=the-code&state=the-state&kind=oidc')
  await expect(page.getByText('Authentication in progress...')).toBeVisible()
  await page.clock.runFor(5500)
  await expect(page.getByText('The sign-in service isn’t answering yet. Still waiting…')).toBeVisible()
  await shot(page, 'callback-waiting')

  await page.clock.runFor(30000)
  await expect(page.getByText(/did not answer just now/)).toBeVisible()
  await expect(page.getByText(/isn’t answering yet/)).toHaveCount(0)
  await shot(page, 'callback-failed')
  await page.getByRole('link', { name: 'Start the sign-in again' }).click()
  await expect(page).toHaveURL(/\/login/)
})
