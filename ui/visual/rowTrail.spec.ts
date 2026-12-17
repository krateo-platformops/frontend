/**
 * A ROW LEAVES NOTHING UNDER ITS COLUMNS, MEASURED. Each column carried a 24px bottom margin of its own, so a Row ended 24px under its
 * last column, the gap to the block below was the page's gap plus 24 (not the same as between other blocks), and a Row that wrapped to a
 * second line had 16 + 24 between its lines.
 *
 * The fixture (main.tsx `?fixture=row-trail`) is a Row of two half-width columns (each a List, served by this spec's mock) and a marker
 * line right after it, then a Row at a width where its two columns wrap. Wanted: the Row ends where its columns end, and wrapped lines
 * are one gutter (16px) apart.
 */
import { expect, test, type Page } from '@playwright/test'

const names = ['alpha', 'beta', 'gamma']
const widgetData = { allowedResources: [], itemTemplate: { primaryText: '{name}', secondaryText: '{note}' }, items: names.map((name) => ({ name, note: `${name} note` })) }

const open = async (page: Page, width: number) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Listy', metadata: { name: 'child', namespace: 'krateo-system', uid: 'child' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.setViewportSize({ height: 800, width })
  await page.goto('/visual/index.html?fixture=row-trail&mode=light')
  await page.getByText('gamma').first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
}

test('1240px: the Row ends where its columns end', async ({ page }) => {
  await open(page, 1240)
  const got = await page.getByTestId('row').evaluate((row) => {
    const grid = row.querySelector('.ant-row')!.getBoundingClientRect()
    const bottoms = [...row.querySelectorAll('.ant-row > .ant-col')].map((column) => column.getBoundingClientRect().bottom)
    return { columnsBottom: Math.max(...bottoms), rowBottom: grid.bottom }
  })
  expect(got.rowBottom - got.columnsBottom, 'nothing under the columns').toBeLessThanOrEqual(0.5)
})

test('390px: columns that wrap are one gutter apart', async ({ page }) => {
  await open(page, 390)
  const gap = await page.getByTestId('row').evaluate((row) => {
    const [first, second] = [...row.querySelectorAll('.ant-row > .ant-col')].map((column) => column.getBoundingClientRect())
    return second.top - first.bottom
  })
  expect(gap, 'one gutter, not gutter plus a margin').toBeLessThanOrEqual(16.5)
  expect(gap).toBeGreaterThanOrEqual(15.5)
})
