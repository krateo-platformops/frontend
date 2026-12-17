/**
 * A TABLE COLUMN THAT SIZES TO ITS CONTENT, MEASURED (frontend `sizeToContent`).
 *
 * The fixture (`?fixture=table-size-to-content`) is the Settings Users table's shape: plain text, a list of pills, an age and a
 * sentence header. A block-level cell (the pills, the age) fills its column, so measuring its laid-out box returned the column's own
 * width and the column never shrank; a header that had already wrapped was measured as narrow as its wrapped lines. Each column must
 * now be as wide as its widest content on one line, plus the cell padding, and the header must stay on one line.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number, mode: string, lang: string) => {
  await page.setViewportSize({ height: 500, width })
  await page.goto(`/visual/index.html?fixture=table-size-to-content&mode=${mode}&lang=${lang}`)
  await page.locator('th[data-size-column="access"]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  // The measure settles on the frame after the first render.
  await page.waitForTimeout(300)
}

/** What a column needs: its widest content on one line (the box a header or a cell's content takes unwrapped), and its cell's inline padding. */
const needs = (page: Page, key: string) => page.evaluate((column) => {
  const cells = [...document.querySelectorAll(`[data-size-column="${column}"]`)] as HTMLElement[]
  const pad = (el: HTMLElement) => parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight)
  const intrinsic = (el: HTMLElement) => {
    const probe = document.createElement('div')
    const style = getComputedStyle(el)
    probe.style.cssText = `position:absolute;visibility:hidden;width:max-content;white-space:nowrap;font:${style.font};letter-spacing:${style.letterSpacing};text-transform:${style.textTransform}`
    const handle = el.querySelector('[role="separator"]')
    for (const child of el.childNodes) {
      if (child !== handle) { probe.append(child.cloneNode(true)) }
    }
    el.parentElement?.parentElement?.parentElement?.parentElement?.append(probe)
    const { width } = probe.getBoundingClientRect()
    probe.remove()
    return width
  }
  const widest = Math.max(...cells.map(intrinsic))
  const [th] = cells.filter((el) => el.tagName === 'TH') as [HTMLElement]
  return { actual: th.getBoundingClientRect().width, headerHeight: th.getBoundingClientRect().height, wanted: widest + pad(th) }
}, key)

for (const mode of ['light', 'dark'] as const) {
  for (const lang of ['en', 'it'] as const) {
    for (const width of [1240, 390] as const) {
      test(`sizeToContent, ${mode}, ${lang}, ${width}px`, async ({ page }) => {
        await open(page, width, mode, lang)
        await expect(page).toHaveScreenshot(`table-size-to-content-${mode}-${lang}-${width}.png`)
        const columns = await Promise.all(['name', 'groups', 'last', 'access'].map(async (key) => ({ key, ...await needs(page, key) })))
        for (const { actual, key, wanted } of columns) {
          // Within a pixel or two of what its content needs: not the stretched width, not narrower.
          expect(Math.abs(actual - wanted), `${key}: ${actual} against ${wanted}`).toBeLessThanOrEqual(3)
        }
        expect(columns[3]?.headerHeight, 'the long header stays on one line').toBeLessThan(60)
      })
    }
  }
}
