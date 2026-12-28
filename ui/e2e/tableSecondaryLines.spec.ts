/**
 * A TABLE CELL'S `secondaryLines`, read in the real built app at 390 and 1240 px. Wide: each line is ONE line, a long one cut with an ellipsis and its full
 * text its title. On a phone, where a `stackBelow` column moves under the cell: the cell's text, then the stacked part, then the lines (the lines come last),
 * and a long line WRAPS (nobody can hover there), so "payments-..." reads in full. `E2E_SHOTS=<dir>` saves a picture, `E2E_DARK=1` draws it dark.
 * The widget data is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, type Locator, test, type Page } from '@playwright/test'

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

const SHOTS = process.env.E2E_SHOTS ?? ''
const DARK = process.env.E2E_DARK === '1'
test.use({ colorScheme: DARK ? 'dark' : 'light' })

const LONG_LINE = 'team: payments-reconciliation-and-settlement-platform-eu-west-production'
const cell = (valueKey: string, stringValue: string, extra: Record<string, unknown> = {}) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey, ...extra })
const table = {
  columns: [{ title: 'Name', valueKey: 'name' }, { stackBelow: 520, title: 'Status', valueKey: 'status' }, { title: 'Namespace', valueKey: 'ns' }],
  dataSource: [[
    cell('name', 'payments-api', { secondaryLines: [{ text: LONG_LINE }, { text: 'env: prod' }, { text: 'owner: ana' }], secondaryLinesMax: 2 }),
    cell('status', 'Ready'),
    cell('ns', 'shop'),
  ]],
}
const fixtures: Record<string, unknown> = {
  'page-table': widget('Flex', 'page-table', { allowedResources: ['tables'], items: [{ resourceRefId: 'tbl' }], vertical: true }, [ref('tbl', 'tables', 'tbl')]),
  tbl: widget('Table', 'tbl', table),
}

const open = async (page: Page, width: number) => {
  await page.setViewportSize({ height: 700, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (target) => target.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (target) => {
    const body = fixtures[new URL(target.request().url()).searchParams.get('name') ?? '']
    return target.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/table')
  await expect(page.getByText('payments-api')).toBeVisible()
}
const shot = async (page: Page, width: number) => {
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/lines-${DARK ? 'dark' : 'light'}-${width}.png` }) }
}
const top = async (target: Locator) => (await target.boundingBox())?.y ?? Number.NaN

test.describe('secondaryLines at 1240px', () => {
  test('each line is one line, a long one is cut and keeps its full text as title; +1 lists the hidden one', async ({ page }) => {
    await open(page, 1240)
    const lines = page.locator('tbody td [class*="lineOne"]')
    await expect(lines).toHaveCount(3)
    await expect(lines.first()).toHaveAttribute('title', LONG_LINE)
    const first = lines.first()
    expect(await first.evaluate((node) => node.getBoundingClientRect().height < 24)).toBe(true)
    await expect(lines.nth(2)).toHaveText('+1')
    await expect(lines.nth(2)).toHaveAttribute('title', 'owner: ana')
    await shot(page, 1240)
  })
})

test.describe('secondaryLines at 390px', () => {
  test('the cell\'s text, then the stacked status, then the lines; a long line wraps in full', async ({ page }) => {
    await open(page, 390)
    const text = await top(page.getByText('payments-api'))
    const part = await top(page.getByText('Status:'))
    const line = page.locator('tbody td [class*="lineOne"]').first()
    expect(text).toBeLessThan(part)
    expect(part).toBeLessThan(await top(line))
    await expect(line).toHaveText(LONG_LINE)
    // Written in full: nothing runs past the cell's edge, and it takes more than one line.
    const drawn = await line.evaluate((node) => ({ client: node.clientWidth, height: node.getBoundingClientRect().height, scroll: node.scrollWidth }))
    expect(drawn.scroll).toBeLessThanOrEqual(drawn.client + 1)
    expect(drawn.height).toBeGreaterThan(20)
    await shot(page, 390)
  })
})
