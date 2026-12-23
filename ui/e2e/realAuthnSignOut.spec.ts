/**
 * Signing out against a REAL authn and a REAL Keycloak (authn#282 `POST /logout`, authn#284 `POST /oidc/logout`), in a real browser.
 *
 * Skipped unless `REAL_AUTHN_URL` is set: it needs authn built from its `feat/provider-signout` branch with `providerSignOut` switched on in one
 * OIDCConfig, a Keycloak that both the browser and authn reach under the same address, and a portal on the redirect address the OIDCConfigs name.
 * The harness that makes all of it (kind, authn, Keycloak, the realm and the OIDCConfigs) is authn's own `hack/e2e/keycloak/kind.sh` with a `SCENARIO`
 * that starts this file; the environment it reads:
 *
 *   REAL_AUTHN_URL      where the test reaches authn (a port-forward), e.g. http://127.0.0.1:43211
 *   REAL_USER, REAL_PASSWORD   a person at Keycloak with no second factor
 *   REAL_ON, REAL_OFF   the names of two OIDCConfig entries: one with `spec.providerSignOut`, one without (today's sign-out)
 *   REAL_KC_HOST        Keycloak's own host name (e.g. keycloak.krateo-system.svc): the browser maps it to 127.0.0.1, where a port-forward on Keycloak's port
 *                       is; authn reaches the same address in the cluster, so the issuer and every address the two use stay the same
 *   E2E_PORT            the port the built app is served on (the OIDCConfigs' redirect address is http://localhost/auth?kind=oidc, so 80)
 *
 * The portal's own backend (the shell's pages) is mocked as in the other specs; authn is NOT: every call to `/sp/authn/**` is forwarded to the real
 * one, and only `/strategies` is narrowed to the entry under test. What is asserted is what the browser and the real services did together.
 */
import { expect, test, type Page } from '@playwright/test'

const AUTHN = process.env.REAL_AUTHN_URL ?? ''
const USER = process.env.REAL_USER ?? ''
const PASSWORD = process.env.REAL_PASSWORD ?? ''
const ON = process.env.REAL_ON ?? 'signout-public'
const OFF = process.env.REAL_OFF ?? 'signout-off'
const PORT = process.env.E2E_PORT ?? '4174'
const PORTAL = PORT === '80' ? 'http://localhost' : `http://localhost:${PORT}`

const KC_HOST = process.env.REAL_KC_HOST ?? ''

test.skip(AUTHN === '', 'needs a real authn and Keycloak (REAL_AUTHN_URL)')

test.use(KC_HOST === '' ? {} : { launchOptions: { args: [`--host-resolver-rules=MAP ${KC_HOST} 127.0.0.1`] } })

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, resourceFullName: 'orders', verb: 'GET' }]),
  orders: widget('Paragraph', 'orders', { text: 'The orders page' }),
}

interface Seen {
  /** `METHOD path -> status` of every call that reached the real authn, in order. */
  authn: string[]
  /** The bodies of the answers of /logout and /oidc/logout. */
  bodies: string[]
}

const wire = async (page: Page, entry: string, seen: Seen) => {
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
  // Every call to authn goes to the real one. Cross-origin by design of the harness, so the test forwards it and the page sees its own origin.
  await context.route('**/sp/authn/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace(/^\/sp\/authn/, '')
    const response = await route.fetch({ url: `${AUTHN}${path}${url.search}` })
    const text = await response.text()
    seen.authn.push(`${request.method()} ${path} -> ${response.status()}`)
    if (path === '/logout' || path === '/oidc/logout') { seen.bodies.push(`${path} ${text}`) }
    if (path === '/strategies') {
      const all = JSON.parse(text) as Array<{ name: string }>

      return route.fulfill({ body: JSON.stringify(all.filter((one) => one.name === entry)), contentType: 'application/json', status: response.status() })
    }

    return route.fulfill({ body: text, contentType: response.headers()['content-type'] ?? 'application/json', headers: { 'cache-control': 'no-store' }, status: response.status() })
  })
}

/** The portal's own sign-in through the provider: the entry's button, Keycloak's form, back at /auth, the shell. */
const signIn = async (page: Page) => {
  await page.goto('/login')
  await page.getByRole('button', { name: /OIDC/ }).click()
  await page.locator('#username').fill(USER)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#kc-login').click()
  await expect(page.getByRole('button', { name: /^[A-Z]{1,2}\b/ }).first()).toBeVisible({ timeout: 30_000 })
}

const signOutFromMenu = async (page: Page) => {
  await page.getByRole('button', { name: /^[A-Z]{1,2}\b/ }).first().click()
  await page.getByRole('button', { name: /^(Sign out|Esci)$/ }).click()
}

test.describe('against the real authn and Keycloak', () => {
  test('provider part ON: the session ends at authn and at Keycloak, and the next sign-in asks for the password', async ({ page }) => {
    const seen: Seen = { authn: [], bodies: [] }
    await wire(page, ON, seen)
    await signIn(page)
    seen.authn.length = 0
    await signOutFromMenu(page)
    await expect(page).toHaveURL(`${PORTAL}/login`, { timeout: 30_000 })
    expect(seen.authn.filter((line) => line.startsWith('POST /logout'))).toEqual(['POST /logout -> 200'])
    expect(seen.authn.filter((line) => line.startsWith('POST /oidc/logout'))).toEqual(['POST /oidc/logout -> 200'])
    expect(seen.bodies.find((line) => line.startsWith('/oidc/logout'))).toContain('"provider":"ended"')
    expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
    expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain('eyJ')
    // Keycloak no longer knows this browser: the provider asks for the password again instead of signing the person in by itself.
    await page.getByRole('button', { name: /OIDC/ }).click()
    await expect(page.locator('#password')).toBeVisible({ timeout: 30_000 })
  })

  test('provider part OFF (today’s sign-out): the provider’s own end-session page, and no call to /oidc/logout', async ({ page }) => {
    const seen: Seen = { authn: [], bodies: [] }
    await wire(page, OFF, seen)
    await signIn(page)
    seen.authn.length = 0
    await signOutFromMenu(page)
    await page.waitForURL(/\/protocol\/openid-connect\/logout|\/login$/, { timeout: 30_000 })
    expect(seen.authn.filter((line) => line.startsWith('POST /oidc/logout'))).toEqual([])
    expect(seen.authn.filter((line) => line.startsWith('POST /logout'))).toEqual(['POST /logout -> 200'])
  })
})
