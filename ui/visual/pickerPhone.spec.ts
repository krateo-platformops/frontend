/**
 * AN OPEN CALENDAR FITS THE WINDOW. antd draws a range picker's two months side by side whatever the window: on a phone the
 * second month and the forward arrows were off screen. ui/index.css stacks the months below 576px. Measured at 390, 320 and
 * 1240: the calendar is inside the window, the forward arrows can be clicked, and a start in one month and an end in the next
 * are both written. At 768 and 1240 the months stay side by side. The calendar opens next to its field when a side has room. The fixture is `?fixture=picker-phone` (pickerPhoneFixture.tsx).
 */
import { expect, type Page, test } from '@playwright/test'

const open = async (page: Page, { at = 'top', height = 844, kind = 'range', mode, width }: { at?: string; height?: number; kind?: string; mode: string; width: number }) => {
  await page.clock.setFixedTime(new Date('2026-11-10T12:00:00Z'))
  await page.setViewportSize({ height, width })
  await page.goto(`/visual/index.html?fixture=picker-phone&kind=${kind}&at=${at}&mode=${mode}&lang=it`)
  await page.locator('.ant-picker input').first().click()
  const calendar = page.locator('.ant-picker-dropdown:visible .ant-picker-panel-container')
  await calendar.waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    // the opening motion has ended
    await Promise.all(document.getAnimations().map((one) => one.finished.catch(() => undefined)))
  })
  return calendar
}

const insideWindow = async (page: Page, width: number, height: number) => {
  await expect(async () => {
    const box = (await page.locator('.ant-picker-dropdown:visible .ant-picker-panel-container').boundingBox())!
    expect(box.x, 'left edge').toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, 'right edge').toBeLessThanOrEqual(width)
    expect(box.y, 'top edge').toBeGreaterThanOrEqual(0)
    expect(box.y + box.height, 'bottom edge').toBeLessThanOrEqual(height)
  }).toPass({ timeout: 3000 })
}

/** The space between the field and the calendar next to it; negative when the calendar covers the field. */
const gap = async (page: Page) => {
  const field = (await page.locator('.ant-picker-range').boundingBox())!
  const box = (await page.locator('.ant-picker-dropdown:visible .ant-picker-panel-container').boundingBox())!
  const below = box.y - (field.y + field.height)
  const above = field.y - (box.y + box.height)
  let side = 'over'
  if (below >= 0) {
    side = 'below'
  } else if (above >= 0) {
    side = 'above'
  }
  return { distance: Math.max(below, above), side }
}

const day = (page: Page, date: string) => page.locator(`.ant-picker-dropdown:visible .ant-picker-cell-in-view[title="${date}"]`)

for (const mode of ['light', 'dark']) {
  for (const [width, height] of [[390, 844], [320, 568], [1240, 900]] as const) {
    test(`${mode} ${width}px: the open range calendar fits and takes a start and an end in two months`, async ({ page }, info) => {
      await open(page, { height, mode, width })
      await page.screenshot({ path: info.outputPath(`range-it-${width}-${mode}.png`) })
      await insideWindow(page, width, height)

      // Both forward arrows (one month, one year) take the calendar on, then back.
      const forward = page.locator('.ant-picker-dropdown:visible .ant-picker-panel').last()
      await forward.locator('.ant-picker-header-next-btn').click({ timeout: 3000 })
      await expect(day(page, '2027-01-15')).toHaveCount(1)
      await forward.locator('.ant-picker-header-super-next-btn').click({ timeout: 3000 })
      await expect(day(page, '2028-01-15')).toHaveCount(1)
      const back = page.locator('.ant-picker-dropdown:visible .ant-picker-panel').first()
      await back.locator('.ant-picker-header-super-prev-btn').click({ timeout: 3000 })
      await back.locator('.ant-picker-header-prev-btn').click({ timeout: 3000 })

      await day(page, '2026-11-20').click({ timeout: 3000 })
      await day(page, '2026-12-05').click({ timeout: 3000 })
      const from = Date.UTC(2026, 10, 20) / 1000
      const to = Date.UTC(2026, 11, 6) / 1000 - 1
      await expect(page.getByTestId('query')).toHaveText(`${from} ${to}`)
    })
  }

  // Where the calendar opens: next to its field on the side that has room, over it only when neither has.
  // Below 576px the position is the fix in ui/index.css: 12px at most. Wider, it is antd's own, untouched, which leaves room for
  // its pointer arrow between the two (14.3px below the field, 15.3px above it).
  for (const [at, width, height, side] of [
    ['top', 390, 844, 'below'], ['row', 390, 844, 'below'], ['drawer', 390, 844, 'below'], ['bottom', 390, 844, 'above'], ['middle', 390, 844, 'over'],
    ['top', 320, 568, 'over'], ['middle', 320, 568, 'over'], ['bottom', 320, 568, 'over'], ['drawer', 320, 568, 'over'], ['row', 320, 568, 'over'],
    ['top', 768, 900, 'below'], ['bottom', 768, 900, 'above'], ['drawer', 768, 900, 'below'], ['row', 768, 900, 'below'],
    ['top', 1240, 900, 'below'], ['bottom', 1240, 900, 'above'], ['drawer', 1240, 900, 'below'], ['row', 1240, 900, 'below'],
  ] as const) {
    test(`${mode} ${width}px, field ${at}: the calendar opens ${side} the field`, async ({ page }, info) => {
      await open(page, { at, height, mode, width })
      await page.screenshot({ path: info.outputPath(`range-it-${width}-${at}-${mode}.png`) })
      await insideWindow(page, width, height)
      await expect(async () => {
        const measured = await gap(page)
        expect(measured.side).toBe(side)
        if (side !== 'over') {
          expect(measured.distance, 'space between field and calendar').toBeLessThanOrEqual(width < 576 ? 12 : 16)
        }
      }).toPass({ timeout: 3000 })
    })
  }

  for (const width of [768, 1240]) {
    test(`${mode} ${width}px: the two months stay side by side`, async ({ page }) => {
      await open(page, { mode, width })
      const panels = page.locator('.ant-picker-dropdown:visible .ant-picker-panel')
      const first = (await panels.first().boundingBox())!
      const second = (await panels.last().boundingBox())!
      expect(second.y).toBe(first.y)
      expect(second.x).toBeGreaterThan(first.x)
    })
  }

  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    for (const kind of ['date', 'week', 'month', 'quarter', 'year']) {
      test(`${mode} ${width}px: the open ${kind} calendar fits`, async ({ page }) => {
        await open(page, { height, kind, mode, width })
        await insideWindow(page, width, height)
      })
    }
  }
}
