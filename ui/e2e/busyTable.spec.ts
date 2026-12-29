/**
 * A table while the new selection is read: an empty one claims nothing, one with rows keeps them dimmed, and the busy
 * line along its top covers none of its controls.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-public`, payload: {}, verb: 'GET' })
const cell = (stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey: 'n' })

const open = async (page: Page, rows: string[]) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const fixtures: Record<string, unknown> = {
    'page-tabs': widget('Flex', 'page-tabs', { allowedResources: ['segmenteds', 'tables'], items: [{ resourceRefId: 'view' }, { resourceRefId: 'rows' }], vertical: true }, [ref('view', 'segmenteds', 'view'), ref('rows', 'tables', 'rows')]),
    rows: widget('Table', 'rows', { columns: [{ title: 'Name', valueKey: 'n' }], dataSource: rows.map((row) => [cell(row)]), exportable: true }),
    view: widget('Segmented', 'view', { fallback: 'day', options: [{ label: 'Day', value: 'day' }, { label: 'Month', value: 'month' }], queryParam: 'view' }),
  }
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  let answer: () => void = () => undefined
  const held = new Promise<void>((resolve) => { answer = resolve })
  await page.route('**/sp/**', async (route) => {
    const url = new URL(route.request().url())
    if (decodeURIComponent(url.search).includes('"view":"month"')) { await held }
    const body = fixtures[url.searchParams.get('name') ?? '']
    await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/tabs')
  await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible()
  return () => { answer() }
}

test('an empty table claims nothing while the new answer is read, and says it once it is', async ({ page }) => {
  const answer = await open(page, [])
  await expect(page.getByText('No rows')).toBeVisible()
  await page.getByText('Month', { exact: true }).click()
  const busy = page.locator('[aria-busy="true"]').filter({ has: page.getByRole('columnheader', { name: 'Name' }) })
  await expect(busy.last().locator('.ant-skeleton')).toBeVisible()
  await expect(page.getByText('No rows')).toHaveCount(0)
  await expect(page.locator('.ant-empty')).toHaveCount(0)
  answer()
  await expect(page.getByText('No rows')).toBeVisible()
  await expect(page.locator('.ant-skeleton')).toHaveCount(0)
})

test('rows stay, dimmed, and the busy line covers none of the table’s controls', async ({ page }) => {
  const answer = await open(page, ['orders', 'invoices'])
  await page.getByText('Month', { exact: true }).click()
  const busy = page.locator('[aria-busy="true"]').filter({ has: page.getByRole('columnheader', { name: 'Name' }) })
  const table = busy.last().locator('> *')
  await expect(table).toHaveCSS('opacity', '0.55')
  await expect(page.getByRole('cell', { name: 'orders' })).toBeVisible()
  const measured = await table.evaluate((root) => {
    const line = getComputedStyle(root, '::after')
    const bottom = root.getBoundingClientRect().top + parseFloat(line.top) + parseFloat(line.height)
    const controls = [...root.querySelectorAll('button, a, input, svg')].map((el) => el.getBoundingClientRect()).filter((box) => box.width && box.height)
    return { content: line.content, controls: controls.length, covered: controls.filter((box) => box.top < bottom).length }
  })
  expect(measured.content).toBe('""')
  expect(measured.controls).toBeGreaterThan(0)
  expect(measured.covered).toBe(0)
  answer()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
})
