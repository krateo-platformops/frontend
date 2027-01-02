/**
 * When a list says that it is loading: its first read (a placeholder), a further page (the spinner under it) and a new selection (the old entries
 * dimmed until the answer is there, so nobody takes them for the new ones). A silent new read of the same list says nothing
 * (src/components/WidgetRenderer/WidgetRenderer.quietReread.test.tsx).
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, resourcesRefs: Record<string, unknown> = { items: [] }) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs, widgetData },
})
const ref = (id: string, resource: string, name: string, query = '') => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-public${query}`, payload: {}, verb: 'GET' })

const gate = () => {
  let open: () => void = () => undefined
  const passed = new Promise<void>((resolve) => { open = resolve })
  return { open: () => { open() }, passed }
}

/** `held` names the read of the list that waits for the test. A list reads on as it is scrolled when its address carries a page and no page size (hooks/useWidgetQuery). */
const start = async (page: Page, held: 'first' | 'further' | 'selection', variant: 'card' | 'row' = 'row') => {
  const snowplow = `http://localhost:${PORT}/sp`
  const wait = gate()
  const list = (pages: number) => widget('Listy', 'entries', {
    allowedResources: [],
    dataSource: Array.from({ length: pages * 40 }, (_, index) => ({ label: `entry ${index + 1}` })),
    itemTemplate: { primaryText: '{label}', rowVariant: variant },
  }, { items: [], slice: { continue: held === 'further' && pages === 1, page: pages, perPage: 40 } })
  const fixtures: Record<string, unknown> = {
    'page-tabs': widget('Flex', 'page-tabs', { allowedResources: ['segmenteds', 'listies'], items: [{ resourceRefId: 'view' }, { resourceRefId: 'entries' }], vertical: true }, { items: [ref('view', 'segmenteds', 'view'), ref('entries', 'listies', 'entries', held === 'further' ? '&page=1' : '')] }),
    view: widget('Segmented', 'view', { fallback: 'day', options: [{ label: 'Day', value: 'day' }, { label: 'Month', value: 'month' }], queryParam: 'view' }),
  }
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name') ?? ''
    const further = url.searchParams.get('page') === '2'
    const isHeld = name === 'entries' && (held === 'first' || (held === 'further' && further) || (held === 'selection' && decodeURIComponent(url.search).includes('"view":"month"')))
    if (isHeld) { await wait.passed }
    const body = name === 'entries' ? list(further ? 2 : 1) : fixtures[name]
    await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/tabs')
  await expect(page.getByText('Month', { exact: true })).toBeVisible()
  return wait.open
}

const spinner = (page: Page) => page.locator('.ant-spin-spinning')

test('the first read shows a placeholder', async ({ page }) => {
  const answer = await start(page, 'first')
  await expect(page.locator('.ant-skeleton')).toBeVisible()
  answer()
  await expect(page.getByText('entry 1', { exact: true })).toBeVisible()
  await expect(page.locator('.ant-skeleton')).toHaveCount(0)
  await expect(spinner(page)).toHaveCount(0)
})

test('a further page shows the spinner under the list', async ({ page }) => {
  const answer = await start(page, 'further')
  await expect(page.getByText('entry 1', { exact: true })).toBeVisible()
  await expect(spinner(page)).toHaveCount(0)
  await page.getByText('entry 40', { exact: true }).scrollIntoViewIfNeeded()
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, 20000)
  await expect(spinner(page)).toBeVisible()
  answer()
  await expect(page.getByText('entry 80', { exact: true })).toBeAttached()
  await expect(spinner(page)).toHaveCount(0)
})

for (const variant of ['row', 'card'] as const) {
  test(`a new selection dims the old entries until the answer is there (${variant})`, async ({ page }) => {
    const answer = await start(page, 'selection', variant)
    await expect(page.getByText('entry 1', { exact: true })).toBeVisible()
    await page.getByText('Month', { exact: true }).click()
    const busy = page.locator('[aria-busy="true"]').filter({ has: page.getByText('entry 1', { exact: true }) })
    await expect(busy.last().locator('> *').first()).toHaveCSS('opacity', '0.55')
    await expect(page.getByText('entry 1', { exact: true })).toBeVisible()
    answer()
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  })
}
