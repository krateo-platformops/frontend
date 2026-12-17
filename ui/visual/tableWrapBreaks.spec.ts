/**
 * A wrapped email column MEASURED: where each address breaks at a phone's width. After the "@", with the domain whole; inside the domain
 * only where the domain alone is wider than the column ("Jane.Doe@exam / ple.com" is the failure). The fixture is main.tsx `?fixture=table-wrap-breaks&width=<n>`.
 */
import { expect, test } from '@playwright/test'

for (const width of [390, 340]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: an email breaks after the @, the domain whole`, async ({ page }) => {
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
          // Does the domain alone fit the column? A hidden copy in the cell's own font, on one line.
          const ruler = document.createElement('span')
          ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap'
          ruler.style.font = getComputedStyle(cell).font
          ruler.textContent = (cell.textContent ?? '').split('@')[1] ?? ''
          document.body.append(ruler)
          const domainFits = ruler.getBoundingClientRect().width <= text.getBoundingClientRect().width
          ruler.remove()
          return { domainFits, out }
        }))
      expect(lines).toHaveLength(3)
      for (const { domainFits, out: pieces } of lines) {
        if (!domainFits) { continue }
        for (const line of pieces.slice(0, -1)) {
          expect(line, `"${pieces.join(' / ')}": a line ends after the @`).toMatch(/@$/)
        }
      }
      expect(lines[0].out.length, 'the narrow column does wrap the first address').toBeGreaterThan(1)
    })
  }
}
