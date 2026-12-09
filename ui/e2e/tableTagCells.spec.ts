/**
 * A Table's `tag` cells in the built app: a tag with a `secondaryText` reason under it, and a Cost column of
 * numbers with one "Measured, not billed" tag row that stays right-aligned, in the light and the dark theme.
 * The widget data is mocked with `page.route`. Screenshots go to the test's output directory (E2E_OUTPUT).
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

const str = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const money = (valueKey: string, numberValue: number) => ({ kind: 'jsonSchemaType', numberValue, type: 'number', valueKey })
const tag = (valueKey: string, stringValue: string, color: string, secondaryText?: string) => ({ color, kind: 'tag', secondaryText, stringValue, valueKey })

const tableData = {
  columns: [{ title: 'Blueprint', valueKey: 'name' }, { title: 'Status', valueKey: 'status' }, { title: 'Cost', valueKey: 'cost' }],
  dataSource: [
    [str('name', 'storefront'), tag('status', 'Ready', 'green'), money('cost', 1280.5)],
    [str('name', 'payments'), tag('status', 'NotReady', 'red', 'Back-off pulling image registry.example/payments:2.1'), money('cost', 96)],
    [str('name', 'sandbox'), tag('status', 'Pending', 'orange'), tag('cost', 'Measured, not billed', 'default')],
    [str('name', 'search'), tag('status', 'Ready', 'green'), money('cost', 4410.25)],
  ],
}

const fixtures: Record<string, unknown> = {
  'page-table': widget('Flex', 'page-table', { allowedResources: ['tables'], vertical: true, items: [{ resourceRefId: 'cost-table' }] }, [ref('cost-table', 'tables', 'cost-table')]),
  'cost-table': widget('Table', 'cost-table', tableData),
}

const open = async (page: Page) => {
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
  await page.goto('/public/table')
  await expect(page.getByText('NotReady')).toBeVisible()
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme, viewport: { height: 600, width: 1100 } })

    test('a tag shows its reason under it, and the Cost column stays right-aligned beside a tag row', async ({ page }, testInfo) => {
      await open(page)
      await expect(page.getByText('Back-off pulling image registry.example/payments:2.1')).toBeVisible()
      await expect(page.getByText('Measured, not billed')).toBeVisible()

      const aligns = await page.locator('tbody tr.ant-table-row').evaluateAll((rows) => rows.map((row) => getComputedStyle(row.children[2]).textAlign))
      expect(aligns).toEqual(['right', 'right', 'right', 'right'])
      // The Status column stays left, and the tag with the long label is not cut.
      const status = await page.locator('tbody tr.ant-table-row').first().evaluate((row) => getComputedStyle(row.children[1]).textAlign)
      expect(['left', 'start']).toContain(status)
      const tagBox = page.locator('.ant-tag', { hasText: 'Measured, not billed' })
      expect(await tagBox.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)

      await page.screenshot({ fullPage: true, path: testInfo.outputPath(`${scheme}-table-tags.png`) })
    })
  })
}
