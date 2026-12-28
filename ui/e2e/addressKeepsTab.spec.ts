/**
 * The open tab survives the controls. The Tabs write `?tab=` with `history.replaceState`, behind the router, so a Select, a
 * Segmented or a search box that wrote its own parameter from the router's earlier copy of the address dropped it and the
 * page jumped back to its first tab. Each control is used on the second tab and the address and the tab must stay.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const fixtures: Record<string, unknown> = {
  ctl: widget('Flex', 'ctl', { allowedResources: ['selects', 'segmenteds', 'inputs'], items: [{ resourceRefId: 'kind' }, { resourceRefId: 'view' }, { resourceRefId: 'find' }] }, [ref('kind', 'selects', 'kind'), ref('view', 'segmenteds', 'view'), ref('find', 'inputs', 'find')]),
  find: widget('Input', 'find', { name: 'find', placeholder: 'Find a thing', queryParam: 'q' }),
  kind: widget('Select', 'kind', { label: 'Kind', name: 'kind', options: [{ label: 'Web', value: 'web' }, { label: 'Db', value: 'db' }], placeholder: 'Any kind', prefix: 'Kind', queryParam: 'kind' }),
  p1: widget('Paragraph', 'p1', { text: 'The first tab' }),
  'page-tabs': widget('Tabs', 'page-tabs', {
    allowedResources: ['paragraphs', 'flexes'],
    items: [{ key: 'first', label: 'First', resourceRefId: 'p1' }, { key: 'controls', label: 'Controls', resourceRefId: 'ctl' }],
  }, [ref('p1', 'paragraphs', 'p1'), ref('ctl', 'flexes', 'ctl')]),
  view: widget('Segmented', 'view', { fallback: 'day', options: [{ label: 'Day', value: 'day' }, { label: 'Month', value: 'month' }], queryParam: 'view' }),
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
  await page.goto('/public/tabs')
  await page.getByRole('tab', { name: 'Controls' }).click()
  await expect(page.getByPlaceholder('Find a thing')).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('controls')
}
const query = (page: Page) => new URL(page.url()).searchParams
const stillOnControls = async (page: Page) => {
  await expect(page.getByRole('tab', { name: 'Controls' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByPlaceholder('Find a thing')).toBeVisible()
  expect(query(page).get('tab')).toBe('controls')
}

test.use({ viewport: { height: 600, width: 1000 } })

test('a Select keeps the open tab', async ({ page }) => {
  await open(page)
  await page.locator('.ant-select').filter({ hasText: 'Kind' }).first()
    .click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Db' }).click()
  await expect.poll(() => query(page).get('kind')).toBe('db')
  await stillOnControls(page)
})

test('a Segmented keeps the open tab, and the Select choice made before', async ({ page }) => {
  await open(page)
  await page.locator('.ant-select').filter({ hasText: 'Kind' }).first()
    .click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Web' }).click()
  await expect.poll(() => query(page).get('kind')).toBe('web')
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await stillOnControls(page)
  expect(query(page).get('kind')).toBe('web')
})

test('a search box keeps the open tab and the other parameters', async ({ page }) => {
  await open(page)
  // Another control's parameter makes the widgets read again, and the box is drawn anew: type into the new one, not into the one going away.
  const before = await page.getByPlaceholder('Find a thing').elementHandle()
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await expect.poll(() => before?.evaluate((node) => node.isConnected)).toBe(false)
  await page.getByPlaceholder('Find a thing').fill('abc')
  await page.getByPlaceholder('Find a thing').press('Enter')
  await expect.poll(() => query(page).get('q')).toBe('abc')
  await stillOnControls(page)
  expect(query(page).get('view')).toBe('month')
})

test('Back and Forward return to the right state, the tab kept', async ({ page }) => {
  await open(page)
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await page.goBack()
  await expect.poll(() => query(page).get('view')).toBe(null)
  expect(query(page).get('tab')).toBe('controls')
  await page.goForward()
  await expect.poll(() => query(page).get('view')).toBe('month')
  expect(query(page).get('tab')).toBe('controls')
})
