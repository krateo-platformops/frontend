import { describe, expect, it } from 'vitest'

import { rowActionsColumnWidth } from './tableColumnWidths'

const tokens = { buttonChrome: 16, buttonFontSize: 12, cellPadding: 8, iconWidth: 19, kebabWidth: 24, spaceGap: 8 }
// The widths Chromium gave these labels in a small bold Inter button at 12px (e2e/tableRowActionsFit.spec.ts).
const drawn: Record<string, number> = { Approva: 49, 'Copia ID client': 82, Rifiuta: 37 }
const labelWidth = (label: string) => drawn[label]

describe('rowActionsColumnWidth with a measured label', () => {
  it('sizes each button by the label as drawn: its text, its chrome, its icon, the gaps and the cell padding', () => {
    const set = [{ icon: 'fa-copy', label: 'Copia ID client' }, { icon: 'fa-check', label: 'Approva' }, { icon: 'fa-xmark', label: 'Rifiuta' }]
    expect(rowActionsColumnWidth(set, 'buttons', { ...tokens, labelWidth })).toBe((82 + 16 + 19) + (49 + 16 + 19) + (37 + 16 + 19) + 2 * 8 + 8)
  })

  it('is narrower than the estimate by letters where the letters are narrow, and never narrower than the label drawn', () => {
    const set = [{ label: 'Copia ID client' }]
    expect(rowActionsColumnWidth(set, 'buttons', { ...tokens, labelWidth })).toBeLessThan(rowActionsColumnWidth(set, 'buttons', tokens))
    expect(rowActionsColumnWidth(set, 'buttons', { ...tokens, labelWidth })).toBeGreaterThanOrEqual(82 + 16 + 8)
  })

  it('without a measurer it is the estimate by letters, as before', () => {
    expect(rowActionsColumnWidth([{ label: 'Approva' }], 'buttons', tokens)).toBe(Math.ceil(7 * 12 * 0.6) + 16 + 8)
  })

  it('the kebab and the inline links of the menu display use the measured label too', () => {
    const inline = [{ inline: true, label: 'Approva' }, { label: 'Rifiuta' }]
    expect(rowActionsColumnWidth(inline, 'menu', { ...tokens, labelWidth })).toBe(49 + 16 + tokens.kebabWidth + tokens.spaceGap + 8)
  })
})
