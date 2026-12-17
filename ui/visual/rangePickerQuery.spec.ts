/**
 * RangePicker `queryParamFrom` / `queryParamTo` MEASURED in the browser: pick two days and read the page's query. Named: the two
 * params hold RFC 3339 times and `from` / `to` / `range` are absent. Unnamed: the picker as it was (epoch seconds, `range=custom`).
 * The fixture is main.tsx `?fixture=range-picker-query&named=<0|1>`.
 */
import { expect, type Page, test } from '@playwright/test'

/** The fixture writes one `name=value` per line. */
const queryOf = (text: string) => new Map(text.split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)] as const))

const pickDays = async (page: Page, named: boolean, mode: string) => {
  await page.setViewportSize({ height: 500, width: 900 })
  await page.goto(`/visual/index.html?fixture=range-picker-query&named=${named ? 1 : 0}&mode=${mode}`)
  const inputs = page.locator('.ant-picker-input input')
  await inputs.first().click()
  await inputs.first().fill('01 Dec 2026')
  await inputs.first().press('Enter')
  await inputs.nth(1).fill('15 Dec 2026')
  await inputs.nth(1).press('Enter')
  await expect(page.getByTestId('query')).not.toHaveText('(no query)')
  await page.evaluate(() => document.fonts.ready)
  return page.getByTestId('query').textContent()
}

for (const mode of ['light', 'dark'] as const) {
  test(`${mode}: named params hold RFC 3339 times and leave from/to/range alone`, async ({ page }) => {
    const query = queryOf((await pickDays(page, true, mode)) ?? '')
    expect(query.get('costFrom')).toMatch(/^2026-12-01T00:00:00(Z|[+-]\d\d:\d\d)$/)
    expect(query.get('costTo')).toMatch(/^2026-12-15T23:59:59(Z|[+-]\d\d:\d\d)$/)
    expect([...query.keys()].filter((key) => ['from', 'to', 'range'].includes(key))).toEqual([])
  })

  test(`${mode}: unnamed keeps from/to in epoch seconds and range=custom`, async ({ page }) => {
    const query = queryOf((await pickDays(page, false, mode)) ?? '')
    expect(query.get('range')).toBe('custom')
    expect(query.get('from')).toMatch(/^\d{10}$/)
    expect(query.get('to')).toMatch(/^\d{10}$/)
  })
}
