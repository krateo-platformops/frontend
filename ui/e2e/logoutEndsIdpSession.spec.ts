/**
 * Logging out ends the identity provider's session, not only the portal's.
 *
 * The bug: `/logout` (and the menu's Log out, and the session prompt's) wiped the portal's own stores and
 * went to /login, so the provider's SSO cookie survived and the next OIDC sign-in came straight back as
 * the previous person without asking for credentials.
 *
 * The provider here is a stub on its own origin (`https://idp.test`) that keeps ONE bit of state, whether
 * its SSO session is alive, exactly as Keycloak's cookie does:
 *   - /auth    : session alive -> redirect back with a code at once (silent); otherwise it asks for credentials
 *                (counted as a prompt), and the person "signs in", which starts the session.
 *   - /logout  : ends the session and redirects to post_logout_redirect_uri.
 * authn's `endSessionURL` / `clientID` extension names are provisional (utils/idpLogout.ts).
 *
 * Every other backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORTAL = 'http://localhost:4174'
const IDP = 'https://idp.test'

type Idp = { authRequests: number; endSession: URL[]; prompts: number; silent: number }

const stubIdp = async (page: Page, options: { advertiseEndSession: boolean }): Promise<Idp> => {
  const idp: Idp = { authRequests: 0, endSession: [], prompts: 0, silent: 0 }
  let ssoSession = false

  // Registered FIRST: Playwright runs the most recently added matching route first.
  await page.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))

  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT: '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system', SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))

  await page.route('**/sp/authn/strategies', (route) => route.fulfill({
    body: JSON.stringify([{
      extensions: {
        authCodeURL: `${IDP}/auth?client_id=krateo-portal&response_type=code&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&state=x`,
        ...(options.advertiseEndSession ? { clientID: 'krateo-portal', endSessionURL: `${IDP}/logout` } : {}),
        redirectURL: `${PORTAL}/auth?kind=oidc`,
      },
      graphics: { backgroundColor: '#fff', displayName: 'Stub IdP', icon: 'fa-key', textColor: '#000' },
      kind: 'oidc',
      name: 'stub',
      path: '/oidc/login',
    }]),
    contentType: 'application/json',
  }))

  await page.route('**/sp/authn/oidc/login**', (route) => route.fulfill({
    body: JSON.stringify({ accessToken: 'a.b.c', groups: ['devs'], strategy: { kind: 'oidc', name: 'stub' }, user: { avatarURL: '', displayName: 'Ada', username: 'ada' } }),
    contentType: 'application/json',
  }))

  await page.route(`${IDP}/auth**`, (route) => {
    const url = new URL(route.request().url())
    idp.authRequests += 1
    if (ssoSession) {
      idp.silent += 1
    } else {
      idp.prompts += 1
      ssoSession = true
    }
    const back = new URL(`${PORTAL}/auth`)
    back.searchParams.set('kind', 'oidc')
    back.searchParams.set('code', 'the-code')
    back.searchParams.set('state', url.searchParams.get('state') ?? '')
    return route.fulfill({ headers: { location: back.toString() }, status: 302 })
  })

  await page.route(`${IDP}/logout**`, (route) => {
    const url = new URL(route.request().url())
    idp.endSession.push(url)
    ssoSession = false
    return route.fulfill({ headers: { location: url.searchParams.get('post_logout_redirect_uri') ?? `${PORTAL}/login` }, status: 302 })
  })

  return idp
}

const signIn = async (page: Page) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Stub IdP' }).click()
  await page.waitForFunction(() => localStorage.getItem('K_user') !== null)
}

test('/logout leaves through the provider, and the next sign-in asks for credentials again', async ({ page }) => {
  const idp = await stubIdp(page, { advertiseEndSession: true })

  await signIn(page)
  expect(idp).toMatchObject({ prompts: 1, silent: 0 })

  await page.goto('/logout')
  await page.waitForURL(`${PORTAL}/login`)

  // The provider was asked to end the session, naming the client and the way back to the portal.
  expect(idp.endSession).toHaveLength(1)
  expect(idp.endSession[0].searchParams.get('client_id')).toBe('krateo-portal')
  expect(idp.endSession[0].searchParams.get('post_logout_redirect_uri')).toBe(`${PORTAL}/login`)
  expect(idp.endSession[0].searchParams.has('id_token_hint')).toBe(false)
  expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()

  // A fresh authorization: the provider prompted again; it did not silently reuse the old session.
  await page.getByRole('button', { name: 'Stub IdP' }).click()
  await page.waitForFunction(() => localStorage.getItem('K_user') !== null)
  expect(idp).toMatchObject({ authRequests: 2, prompts: 2, silent: 0 })
})

test('an authn that does not advertise the end-session address keeps today\'s local logout', async ({ page }) => {
  const idp = await stubIdp(page, { advertiseEndSession: false })
  await signIn(page)

  await page.goto('/logout')
  await page.waitForURL(`${PORTAL}/login`)

  expect(idp.endSession).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('K_user'))).toBeNull()
})
