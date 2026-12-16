import { describe, expect, it } from 'vitest'

import { rowActionsColumnWidth } from './tableColumnWidths'

const tokens = { buttonChrome: 16, buttonFontSize: 14, cellPadding: 16, iconWidth: 20, kebabWidth: 24, spaceGap: 8 }

describe('rowActionsColumnWidth with inline links', () => {
  it('without inline the menu display is the kebab and its padding, as before', () => {
    expect(rowActionsColumnWidth([{ label: 'Manage' }, { label: 'Delete' }], 'menu', tokens)).toBe(40)
  })

  it('an inline link adds its own width and the kebab stays while another action does', () => {
    const only = rowActionsColumnWidth([{ inline: true, label: 'Manage access' }], 'menu', tokens)
    const withKebab = rowActionsColumnWidth([{ inline: true, label: 'Manage access' }, { label: 'Delete' }], 'menu', tokens)
    expect(only).toBeGreaterThan(40)
    expect(withKebab - only).toBe(tokens.kebabWidth + tokens.spaceGap)
  })

  it('the buttons display ignores inline', () => {
    expect(rowActionsColumnWidth([{ inline: true, label: 'Go' }, { label: 'Del' }], 'buttons', tokens)).toBe(rowActionsColumnWidth([{ label: 'Go' }, { label: 'Del' }], 'buttons', tokens))
  })
})
