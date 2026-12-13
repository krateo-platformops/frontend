/**
 * A list of plain bar rows is laid out per LIST, in a real browser (jsdom does no grid): at a width that
 * fits, every row's track starts at the same x, the label column is as wide as the longest label and no
 * label is cut; at a width that does not, the WHOLE list stacks (each bar on its own line under its name,
 * label under the bar), never some rows. Resizing back and forth settles on one layout per width.
 * The widget data is mocked with `page.route`; nothing leaves the machine.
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

const LONGEST = '5 · 2 need attention'
const fixtures: Record<string, unknown> = {
  'bar-list': widget('Listy', 'bar-list', {
    dataSource: [
      { label: LONGEST, name: 'WebApp', percent: 50 },
      { label: '3 · 1 need attention', name: 'PostgresDatabase', percent: 30 },
      { label: '2', name: 'StaticSite', percent: 20 },
    ],
    itemTemplate: { bar: { color: { value: 'green' }, label: '{label}', percent: '{percent}' }, primaryText: '{name}' },
  }),
  'page-bars': widget('Flex', 'page-bars', { allowedResources: ['listies'], items: [{ resourceRefId: 'bar-list' }], vertical: true }, [ref('bar-list', 'listies', 'bar-list')]),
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
  await page.goto('/public/bars')
  await expect(page.getByText('PostgresDatabase')).toBeVisible()
}

/** Where each row's track and label start, and whether the list is the grid, read from the page. */
const measure = (page: Page) => page.evaluate(() => {
  const list = document.querySelector('.ant-list') as HTMLElement
  const rows = [...document.querySelectorAll('.ant-list-item')]
  const x = (element: Element | null) => Math.round(element?.getBoundingClientRect().left ?? -1)
  const y = (element: Element | null) => Math.round(element?.getBoundingClientRect().top ?? -1)
  return {
    cutLabels: [...document.querySelectorAll('[class*="barLabel"]')].filter((label) => label.scrollWidth > label.clientWidth + 1).length,
    grid: getComputedStyle(list.querySelector('.ant-list-items') as HTMLElement).display === 'grid',
    labelsBelowTracks: rows.map((row) => y(row.querySelector('[class*="barLabel"]')) > y(row.querySelector('.ant-progress'))),
    nameAboveTracks: rows.map((row) => y(row.querySelector('[class*="metaTitle"]')) < y(row.querySelector('.ant-progress'))),
    sameLine: rows.map((row) => Math.abs(y(row.querySelector('[class*="metaTitle"]')) - y(row.querySelector('.ant-progress'))) < 20),
    trackLefts: rows.map((row) => x(row.querySelector('.ant-progress'))),
  }
})

test.describe('a plain bar list', () => {
  test('1440: one grid, every track starts at the same x, no label cut', async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1440 })
    await open(page)
    const layout = await measure(page)
    expect(layout.grid).toBe(true)
    expect(new Set(layout.trackLefts).size).toBe(1)
    expect(layout.cutLabels).toBe(0)
    expect(layout.sameLine.every(Boolean)).toBe(true)
  })

  test('390: the whole list is stacked, every row, with its label under the bar', async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 390 })
    await open(page)
    const layout = await measure(page)
    expect(layout.grid).toBe(false)
    expect(layout.nameAboveTracks.every(Boolean)).toBe(true)
    expect(layout.labelsBelowTracks.every(Boolean)).toBe(true)
    expect(layout.cutLabels).toBe(0)
  })

  test('resizing back and forth across the threshold settles on one layout per width', async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1440 })
    await open(page)
    // Never mixed: at each width either every row shares a track x (grid) or every row is stacked.
    const settleAt = async (width: number) => {
      await page.setViewportSize({ height: 900, width })
      await expect.poll(async () => (await measure(page)).grid).toBe(width === 1440)
      const layout = await measure(page)
      if (layout.grid) {
        expect(new Set(layout.trackLefts).size).toBe(1)
      } else {
        expect(layout.nameAboveTracks.every(Boolean)).toBe(true)
      }
    }
    await settleAt(390)
    await settleAt(1440)
    await settleAt(390)
    await settleAt(1440)
  })
})
