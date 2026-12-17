/**
 * A wrapped email column MEASURED: where each address breaks at a phone's width. After the "@" or after a dot of the domain, never inside a
 * word ("Jane.Doe@exam / ple.com"). The fixture is main.tsx `?fixture=table-wrap-breaks&width=<n>`.
 */
import { expect, test } from '@playwright/test'

for (const width of [390, 340]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: an email breaks after the @ or a domain dot, not inside a word`, async ({ page }) => {
      await page.setViewportSize({ height: 600, width: 1440 })
      await page.goto(`/visual/index.html?fixture=table-wrap-breaks&width=${width}&mode=${mode}`)
      await page.getByTestId('table').locator('tbody tr')
        .first()
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const lines = await page.getByTestId('table').locator('tbody tr td:nth-child(2)')
        .evaluateAll((cells) => cells.map((cell) => {
          const text = cell.firstElementChild ?? cell
          const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT)
          const out: string[] = []
          let top = -1
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const value = node.textContent ?? ''
            for (let index = 0; index < value.length; index += 1) {
              const range = document.createRange()
              range.setStart(node, index)
              range.setEnd(node, index + 1)
              const [box] = range.getClientRects()
              if (!box) { continue }
              if (Math.abs(box.top - top) > 4) {
                out.push('')
                top = box.top
              }
              out[out.length - 1] += value[index]
            }
          }
          return out
        }))
      expect(lines).toHaveLength(3)
      for (const pieces of lines) {
        for (const line of pieces.slice(0, -1)) {
          expect(line, `"${pieces.join(' / ')}": a line ends after the @ or a dot`).toMatch(/[@.]$/)
        }
      }
      expect(lines[0].length, 'the narrow column does wrap the first address').toBeGreaterThan(1)
    })
  }
}
