import type { Locator, Page } from '@playwright/test'

/** What a focus-ring check measures. The first spec to need it is focus.spec.ts; the reference ring is the one ui/index.css defines. */
export type Ring = { color: string; offset: string; style: string; width: string }

export const ringOf = (locator: Locator): Promise<Ring> => locator.evaluate((element) => {
  const style = getComputedStyle(element)
  return { color: style.outlineColor, offset: style.outlineOffset, style: style.outlineStyle, width: style.outlineWidth }
})

/** `--primary-color` as the browser resolves it, in the rgb() form computed styles use. */
export const primary = (page: Page): Promise<string> => page.evaluate(() => {
  const probe = document.createElement('span')
  probe.style.color = 'var(--primary-color)'
  document.body.append(probe)
  const resolved = getComputedStyle(probe).color
  probe.remove()
  return resolved
})

const luminance = (rgb: string): number => {
  const [red, green, blue] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((channel) => {
    const unit = channel / 255
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}
export const contrast = (one: string, other: string): number => {
  const [light, dark] = [luminance(one), luminance(other)].sort((first, second) => second - first)
  return (light + 0.05) / (dark + 0.05)
}
