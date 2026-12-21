/**
 * `textareas[].fill` in a real browser: a Form in a side drawer with a one-line field and a TextArea of
 * `rows: 12`. With `fill` the TextArea takes the height left in the drawer's body and is never under 12
 * lines; on a short screen it stays 12 lines and the body scrolls. Without `fill` it is exactly 12 rows,
 * as before. jsdom does not lay anything out, so this is where the sizes are measured.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 * `FORM_SHOTS=<dir>` also saves a screenshot of the open drawer at 1000px.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const ROWS = 12

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

const schema = JSON.stringify({
  /* eslint-disable-next-line sort-keys/sort-keys-fix -- the property order is the field order */
  properties: { subject: { title: 'Subject', type: 'string' }, body: { title: 'Body', type: 'string' } },
  type: 'object',
})

const fixturesFor = (fill: boolean): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'compose-form': widget('Form', 'compose-form', { buttonConfig: { primary: { label: 'Send' } }, layout: 'vertical', stringSchema: schema, submitPost: { path: '/send', responses: [{ result: { status: 'success', title: 'Done' }, when: { status: [200] } }] }, textareas: [{ ...(fill ? { fill: true } : {}), name: 'body', rows: ROWS }] }),
  'open-compose': widget('Button', 'open-compose', { actions: { openDrawer: [{ id: 'compose', resourceRefId: 'compose-form', title: 'Compose', type: 'openDrawer' }] }, clickActionId: 'compose', label: 'Compose', type: 'primary' }, [ref('compose-form', 'forms', 'compose-form')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons'], items: [{ resourceRefId: 'open-compose' }], vertical: true }, [ref('open-compose', 'buttons', 'open-compose')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
})

const openDrawer = async (page: Page, fill: boolean) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const fixtures = fixturesFor(fill)
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await page.getByRole('button', { name: 'Compose' }).click()
  const body = page.locator('.ant-drawer-body')
  await expect(body.locator('textarea')).toBeVisible()
  // the slide-in is done when the drawer's right edge is the screen's
  const { width } = page.viewportSize()!
  await expect.poll(async () => {
    const box = (await page.locator('.ant-drawer-content-wrapper').boundingBox())!
    return Math.round(box.x + box.width)
  }).toBe(width)
  return body
}

/** the TextArea's box and the line height it is drawn with */
const measure = async (page: Page, fill: boolean) => {
  const body = await openDrawer(page, fill)
  const area = body.locator('textarea')
  const box = (await area.boundingBox())!
  const bodyBox = (await body.boundingBox())!
  const numbers = await body.evaluate((element) => {
    const style = getComputedStyle(element)
    const textarea = element.querySelector('textarea')!
    const own = getComputedStyle(textarea)
    return { clientHeight: element.clientHeight, lineHeight: parseFloat(own.lineHeight), padBottom: parseFloat(style.paddingBottom), scrollHeight: element.scrollHeight }
  })
  const input = (await body.locator('input').first().boundingBox())!
  return { areaBottom: box.y + box.height, areaHeight: box.height, areaRight: box.x + box.width, bodyBottom: bodyBox.y + bodyBox.height, inputRight: input.x + input.width, ...numbers }
}

test.describe('textareas fill in a drawer', () => {
  test.use({ viewport: { height: 1000, width: 1440 } })

  test('with fill the TextArea takes the height left, to the drawer body\'s bottom', async ({ page }) => {
    const measured = await measure(page, true)
    if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/textarea-fill-1000.png` }) }
    // (a) its bottom edge is within 40px of the body's content bottom (the body's own bottom padding is not the form's)
    expect(measured.bodyBottom - measured.padBottom - measured.areaBottom).toBeLessThanOrEqual(40)
    expect(measured.bodyBottom - measured.padBottom - measured.areaBottom).toBeGreaterThanOrEqual(-1)
    // it is as wide as the field above it, not a column of its own width
    expect(Math.abs(measured.areaRight - measured.inputRight)).toBeLessThanOrEqual(2)
    // (b) at least 12 lines
    expect(measured.areaHeight).toBeGreaterThanOrEqual(ROWS * measured.lineHeight)
    // and it grew well past them
    expect(measured.areaHeight).toBeGreaterThan(ROWS * measured.lineHeight * 1.5)
  })

  test('without fill the TextArea is exactly its 12 rows (control)', async ({ page }) => {
    const measured = await measure(page, false)
    const base = measured.areaHeight
    expect(Math.abs(measured.areaRight - measured.inputRight)).toBeLessThanOrEqual(2)
    expect(base).toBeGreaterThanOrEqual(ROWS * measured.lineHeight)
    expect(base).toBeLessThan((ROWS + 1) * measured.lineHeight + 20)
    expect(measured.bodyBottom - measured.padBottom - measured.areaBottom).toBeGreaterThan(40)
  })

  test('on a short screen with fill the TextArea stays 12 lines and the body scrolls', async ({ page }) => {
    await page.setViewportSize({ height: 360, width: 1440 })
    const measured = await measure(page, true)
    // (c) still at least 12 lines, and the body scrolls instead
    expect(measured.areaHeight).toBeGreaterThanOrEqual(ROWS * measured.lineHeight)
    expect(measured.scrollHeight).toBeGreaterThan(measured.clientHeight)
  })
})
