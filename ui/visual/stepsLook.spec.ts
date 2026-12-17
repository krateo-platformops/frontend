/**
 * STEPS, ONE LOOK (approved, 16 December 2026): coloured bars, across or down, by the room the widget's OWN container has.
 * Each case is a baseline picture, in a box of 1240px and of 390px, light and dark, English and Italian, with 3, 4 and 6
 * steps with long titles; geometry is checked beside it:
 * - 1240: every step on one row (across), a bar on top of each;
 * - 390: the steps one under the other (down), none wider than the box, the bar on the left;
 * - `narrow=current` and steps with no details: one line of thin bars and only the current step's text;
 * - steps that are only titles: the thin form (see below);
 * - nothing is now: no step carries aria-current;
 * - the text of a step not started reads at 4.5:1 or better on the page's background.
 */
import { expect, test, type Page } from '@playwright/test'

const rows = (page: Page) => page.getByTestId('steps').locator('ol > li')
  .evaluateAll((items) => {
    const origin = items[0].closest('[data-testid="steps"]')!.getBoundingClientRect().left
    return items.map((item) => {
      const box = item.getBoundingClientRect()
      return { left: Math.round(box.left - origin), right: Math.round(box.right - origin), top: Math.round(box.top) }
    })
  })

const open = async (page: Page, query: string) => {
  // The 1240px box must fit the viewport, or the picture of it is cut at the viewport's edge.
  await page.setViewportSize({ height: 900, width: 1300 })
  await page.goto(`/visual/index.html?fixture=steps-look&${query}`)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByTestId('steps').locator('ol')).toBeVisible()
  await page.waitForTimeout(200)
}

for (const lang of ['en', 'it'] as const) {
  test.describe(lang, () => {
    test.use({ locale: lang === 'it' ? 'it-IT' : 'en-US' })
    for (const mode of ['light', 'dark'] as const) {
      for (const width of [1240, 390]) {
        for (const count of [3, 4, 6]) {
          test(`${count} steps, ${width}px, ${mode}`, async ({ page }) => {
            await open(page, `count=${count}&width=${width}&lang=${lang}&mode=${mode}&failed=${count === 6 ? 1 : 0}`)
            const items = await rows(page)
            expect(items).toHaveLength(count)
            if (width === 1240) {
              expect(new Set(items.map((item) => item.top)).size, 'one row').toBe(1)
            } else {
              expect(new Set(items.map((item) => item.top)).size, 'one under the other').toBe(count)
              for (const item of items) { expect(item.right).toBeLessThanOrEqual(width + 1) }
            }
            await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-look-${count}-${width}-${mode}-${lang}.png`)
          })
        }
      }
    }

    test('narrow: current: one line of thin bars and the current step only', async ({ page }) => {
      await open(page, `count=4&width=390&lang=${lang}&narrow=current&mode=light`)
      const items = await rows(page)
      expect(new Set(items.map((item) => item.top)).size, 'one line').toBe(1)
      await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-look-current-${lang}.png`)
    })

    // The thin form (steps that are only titles): a 4px bar each in one row, the title under it, the share of the step in
    // progress filling its bar. Long titles that no longer fit on a phone fall back to the compact form.
    for (const [name, query] of [['three-percent', 'count=3&percent=40'], ['four-failed-long', 'count=4&long=1&failed=1'], ['four-long', 'count=4&long=1']] as const) {
      for (const mode of ['light', 'dark']) {
        for (const width of [1240, 390]) {
          test(`thin form, ${name}, ${width}px, ${mode}`, async ({ page }) => {
            await open(page, `${query}&thin=1&width=${width}&lang=${lang}&mode=${mode}`)
            const thin = await page.getByTestId('steps').locator('ol[class*="thinRow"]').count()
            if (thin) {
              const boxes = await page.getByTestId('steps').locator('ol > li').evaluateAll((items) => items.map((item) => ({ clipped: [...item.querySelectorAll('[class*="thinTitle"]')].some((title) => title.scrollWidth > title.clientWidth + 1), height: item.getBoundingClientRect().height, top: item.getBoundingClientRect().top })))
              expect(new Set(boxes.map((box) => box.top)).size, 'one row').toBe(1)
              // A bar (4px), the gap and one line of 16px: no reserved height under the title.
              for (const box of boxes) { expect(box.height).toBeLessThanOrEqual(32) }
              expect(boxes.some((box) => box.clipped), 'a title cut by an ellipsis').toBe(false)
            } else {
              // Titles too long for one row each: the compact form of a phone, never a title cut short.
              expect(width, 'the thin form must hold at desktop width').toBe(390)
            }
            await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-thin-${name}-${width}-${mode}-${lang}.png`)
          })
        }
      }
    }

    test('no step is now: nothing is current, nothing says Now', async ({ page }) => {
      await open(page, `count=3&width=1240&lang=${lang}&now=0&mode=light`)
      await expect(page.locator('[aria-current]')).toHaveCount(0)
      await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-look-nonow-${lang}.png`)
    })

    for (const mode of ['light', 'dark']) {
      test(`the text of a step not started reads at 4.5:1 or better, ${mode}`, async ({ page }) => {
        await open(page, `count=4&width=1240&lang=${lang}&mode=${mode}`)
        const ratio = await page.getByTestId('steps').locator('li[data-status="wait"]').first()
          .evaluate((item) => {
            const channels = (value: string) => (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
            const linear = (channel: number) => {
              const unit = channel / 255
              return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
            }
            const luminance = (rgb: number[]) => 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2])
            const text = channels(getComputedStyle(item.querySelector('span:nth-child(2)')!).color)
            let node: Element | null = item
            let background = [255, 255, 255]
            while (node) {
              const color = getComputedStyle(node).backgroundColor
              if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') {
                background = channels(color)
                break
              }
              node = node.parentElement
            }
            const [light, dark] = [luminance(text), luminance(background)].sort((one, other) => other - one)
            return (light + 0.05) / (dark + 0.05)
          })
        expect(ratio, `${mode} contrast`).toBeGreaterThanOrEqual(4.5)
      })
    }
  })
}

// Charts written before the one look, setting nothing new, still draw right: the same bars, in the box they are given.
for (const width of [1240, 390]) {
  test(`legacy charts, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1300 })
    await page.goto(`/visual/index.html?fixture=steps-legacy&width=${width}&mode=light`)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.getByTestId('steps').locator('ol').first()).toBeVisible()
    await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-legacy-${width}.png`)
  })
}
