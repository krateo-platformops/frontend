/**
 * A PUBLIC page taller than the screen scrolls, and a refused submit brings the first invalid
 * field into view.
 *
 * html, body and #root are `overflow: hidden` (index.css) because the signed-in shell scrolls its
 * own content. A public page lives outside the shell, so unless the page is its own scroll
 * container, whatever sits below the fold is unreachable by the wheel. This loads the built app
 * in Chromium and scrolls with the wheel, as a person would; programmatic scrolling would hide
 * the bug, since `scrollIntoView` reaches a clipped element.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const properties: Record<string, unknown> = Object.fromEntries([
  ...['fullName', 'email', 'company', 'role', 'phone', 'country', 'team'].map((key) => [key, { title: key, type: 'string' }]),
  ['useCase', { title: 'What would you like to use it for?', type: 'string' }],
  ['consent', { title: 'I agree to the processing of my details', type: 'boolean' }],
  ['newsletter', { title: 'Send me occasional news', type: 'boolean' }],
])
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'request-access': widget('Form', 'request-access', {
    checkboxes: [{ name: 'consent', requiredMessage: 'Please agree to continue.' }, { name: 'newsletter' }],
    schema: { properties, required: ['fullName', 'email', 'consent'], type: 'object' },
    submitPost: { path: '/public-api/request-access', responses: [{ status: 200, result: { title: 'Thanks' } }] },
  }),
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [{
    allowed: true,
    id: 'form',
    path: '/call?resource=forms&apiVersion=widgets.templates.krateo.io/v1beta1&name=request-access&namespace=krateo-public',
    payload: {},
    verb: 'GET',
  }]),
}

const open = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/public-api/request-access', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/request-access')
  await expect(page.getByLabel('fullName')).toBeVisible()
}

const inView = (page: Page, locator: ReturnType<Page['locator']>) => locator.evaluate((element) => {
  const box = element.getBoundingClientRect()
  return box.top >= 0 && box.bottom <= window.innerHeight
})

for (const [name, viewport] of [['desktop 1512x857', { height: 857, width: 1512 }], ['phone 390x700', { height: 700, width: 390 }]] as const) {
  test.describe(name, () => {
    test.use({ viewport })

    test('the wheel over the form reaches the consent checkbox', async ({ page }) => {
      await open(page)
      const consent = page.getByRole('checkbox', { name: /I agree to the processing/ })
      await page.getByLabel('fullName').hover()
      for (let step = 0; step < 15 && !(await inView(page, consent)); step += 1) { await page.mouse.wheel(0, 300) }
      expect(await inView(page, consent)).toBe(true)
      await consent.check()
      await expect(consent).toBeChecked()
    })

    test('a refused submit scrolls the first invalid field into view with its error', async ({ page }) => {
      await open(page)
      // Fill the first required fields apart from `email`, so the first invalid field is below nothing yet in view only if scrolled to
      await page.getByLabel('fullName').fill('Ada')
      await page.getByLabel('email').fill('')
      const submit = page.getByRole('button', { name: /submit/i })
      await submit.scrollIntoViewIfNeeded()
      await submit.click()
      const error = page.locator('.ant-form-item-explain-error').first()
      await expect(error).toBeVisible()
      expect(await inView(page, error)).toBe(true)
    })
  })
}
