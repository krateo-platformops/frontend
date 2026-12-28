/**
 * The sign-in-again window with several sign-in methods is taller than the screen. It was centred by its outer box, so its
 * first part sat above what scrolling can reach: the title and the first form could not be seen or clicked. A real browser,
 * real clicks: the first and the last form, on a desktop and a phone, with the refusal shown.
 * `E2E_SHOTS`, when set, is a directory that receives the pictures.
 */
/* eslint-disable no-await-in-loop -- one form after the other, in one page */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const layout = widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, payload: {}, verb: 'GET' }])
const directory = (name: string, displayName: string) => ({ graphics: { displayName }, kind: 'ldap', name, path: '/ldap/login' })
const basic = { kind: 'basic', name: 'basic', path: '/basic/login' }

const openWindow = async (page: Page, methods: unknown[]) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/strategies')) {
      return route.fulfill({ body: JSON.stringify(methods), contentType: 'application/json' })
    }
    if (url.pathname.endsWith('/login')) {
      return route.fulfill({ body: JSON.stringify({ details: { causes: [{ reason: 'InvalidCredentials' }] } }), contentType: 'application/json', status: 403 })
    }
    if (url.searchParams.get('name') === 'app-shell') {
      return route.fulfill({ body: JSON.stringify(layout), contentType: 'application/json' })
    }
    return route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 })
  })
  await page.goto('/')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').locator('form').first()).toBeVisible()
}

const shoot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) { await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` }) }
}

const METHODS = { one: [basic], three: [basic, directory('company', 'Company directory'), directory('partners', 'Partner directory')] }

for (const [width, height] of [[1240, 800], [390, 844]] as const) {
  for (const [count, methods] of Object.entries(METHODS)) {
    test(`${count} method(s) at ${width}x${height}: title seen at opening, every form usable, the refusal at its form`, async ({ page }) => {
      await page.setViewportSize({ height, width })
      await openWindow(page, methods)
      await expect(page.getByRole('dialog').locator('h2')).toBeInViewport()
      await shoot(page, `${count}-${width}-open`)
      const forms = page.getByRole('dialog').locator('form')
      for (const index of [methods.length - 1, 0]) {
        const form = forms.nth(index)
        const password = form.locator('input[type=password]')
        await password.fill('not-it')
        await form.locator('button[type=submit]').click({ timeout: 5000 })
        await expect(form.getByRole('alert')).toBeInViewport()
        await expect(password).toHaveValue('')
        await expect(password).toBeFocused()
        await shoot(page, `${count}-${width}-refused-${index}`)
      }
    })
  }
}
