/**
 * A single Select with its name in front ("Raggruppa per tag  Nessuno"), narrow, as in the costs tab at 390: the words it shows are written in
 * full, not cut to "Ne…", whether they are the chosen option or the placeholder, and the placeholder is drawn in the placeholder grey, not
 * the value's black. Pictures go to E2E_SHOTS when it is set (E2E_DARK=1 for the dark theme).
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const SHOTS = process.env.E2E_SHOTS
const DARK = process.env.E2E_DARK === '1'

const groupBy = (name: string, extra: Record<string, unknown>) => widget('Select', name, {
  label: 'Raggruppa per tag',
  name: 'groupBy',
  options: [{ label: 'Nessuno', value: 'none' }, { label: 'Centro di costo', value: 'cost-center' }, { label: 'Ambiente', value: 'env' }],
  placeholder: 'Nessuno',
  prefix: 'Raggruppa per tag',
  queryParam: 'groupBy',
  ...extra,
})
const sibling = widget('Select', 'sib', {
  label: 'Righe',
  name: 'rows',
  options: [{ label: 'Per giorno', value: 'day' }, { label: 'Per mese', value: 'month' }],
  placeholder: 'Per giorno',
  prefix: 'Righe',
  queryParam: 'rows',
})
const pageOf = (slug: string, selects: string[]) => widget('Flex', `page-${slug}`, { allowedResources: ['selects'], items: selects.map((id) => ({ resourceRefId: id })) }, selects.map((id) => ref(id, 'selects', id)))
const fixtures: Record<string, unknown> = {
  chosen: groupBy('chosen', { defaultValue: 'none' }),
  idle: groupBy('idle', {}),
  'page-chosen': pageOf('chosen', ['chosen', 'sib']),
  'page-idle': pageOf('idle', ['idle', 'sib']),
  sib: sibling,
}

const open = async (page: Page, slug: string) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(`/public/${slug}`)
  await expect(page.locator('.ant-select').first()).toBeVisible()
}

/** What the field draws as its words: whether they fit their box, and in what colour. */
const words = async (page: Page, name: string) => {
  const field = page.locator('.ant-select').filter({ hasText: name }).first()

  return field.evaluate((select) => {
    const text = select.querySelector<HTMLElement>('[class*="select-content-value"], [class*="select-content-has-value"], [class*="selection-item"], [class*="select-placeholder"], [class*="select-content-placeholder"], [class*="selection-placeholder"]')
    if (!text) { return { color: '', cut: true, found: false, shown: '' } }
    return { color: getComputedStyle(text).color, cut: text.scrollWidth > text.clientWidth, found: true, shown: text.textContent ?? '' }
  })
}

test.use({ colorScheme: DARK ? 'dark' : 'light', viewport: { height: 400, width: 390 } })

for (const slug of ['chosen', 'idle']) {
  test(`${slug}: the words after the name are written in full at 390, not cut to "Ne…"`, async ({ page }) => {
    await open(page, slug)
    const seen = await words(page, 'Raggruppa per tag')
    expect(seen.found).toBe(true)
    expect(seen.shown).toBe('Nessuno')
    expect(seen.cut).toBe(false)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/select-single-${slug}-${DARK ? 'dark' : 'light'}.png` }) }
  })
}

test('the idle words are in the placeholder grey, the chosen ones in the value colour, and the neighbour agrees', async ({ page }) => {
  await open(page, 'idle')
  const idle = await words(page, 'Raggruppa per tag')
  const neighbour = await words(page, 'Righe')
  // Both are idle placeholders here: one colour for both.
  expect(idle.color).toBe(neighbour.color)
  await open(page, 'chosen')
  const chosen = await words(page, 'Raggruppa per tag')
  expect(chosen.color).not.toBe(idle.color)
})
