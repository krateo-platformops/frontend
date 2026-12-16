/**
 * ONE DISABLED LOOK FOR EVERY BUTTON, measured in a real browser (portal review of #894: a disabled "Create
 * composition" with an icon had a grey fill and dark text and read as clickable, beside a disabled Form
 * button drawn in antd's faint disabled text).
 *
 * The fixture (main.tsx `?fixture=disabled-button`) draws a disabled Button, primary and default, with and
 * without an icon, as the Button widget, as the Button widget with a note and as a plain antd Button (a Form's submit is one). Each
 * must carry antd's disabled text colour and fill, and look the same whatever its type, icon or origin.
 */
import { expect, test, type Page } from '@playwright/test'

type Paint = { background: string; border: string; color: string; opacity: string }

const paintsOf = (page: Page): Promise<Record<string, Paint>> => page.locator('button:disabled').evaluateAll((buttons) => Object.fromEntries(buttons.map((button) => {
  const style = getComputedStyle(button)
  return [button.textContent ?? '', { background: style.backgroundColor, border: style.borderTopColor, color: style.color, opacity: style.opacity }]
})))

for (const mode of ['light', 'dark'] as const) {
  test(`every disabled Button wears antd's disabled text colour and fill · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=disabled-button&mode=${mode}`)
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' })
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('button:disabled')).toHaveCount(12)
    const paints = await paintsOf(page)
    // The reference is the faint disabled text of the plain antd Button with no icon, which is what a Form's submit is.
    const [reference] = [paints['plain default no icon']]
    for (const [name, paint] of Object.entries(paints)) {
      expect(paint.color, `${name}: label colour`).toBe(reference.color)
      expect(paint.opacity, `${name}: opacity`).toBe('1')
    }
    const primary = paints['plain primary no icon']
    const dflt = paints['plain default no icon']
    for (const [name, paint] of Object.entries(paints)) {
      const expected = name.includes('primary') ? primary : dflt
      expect(paint.background, `${name}: fill`).toBe(expected.background)
      expect(paint.border, `${name}: border`).toBe(expected.border)
    }
  })
}
