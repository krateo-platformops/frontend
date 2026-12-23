// @vitest-environment jsdom
/**
 * A row menu whose neighbouring entries are disabled for the same reason says it once, ABOVE them, as the heading of a group between two dividers
 * (nothing is greyed out without its reason in view); each entry carries it as hidden text for a screen reader. Another reason or an enabled entry breaks the run.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RowActionControls, type RowAction } from './RowActions'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

afterEach(cleanup)

const off = (label: string, disabledReason: string): RowAction => ({ actionId: label, disabled: true, disabledReason, label })
const on = (label: string): RowAction => ({ actionId: label, label })

const openMenu = async (rowActions: RowAction[]) => {
  render(<App><RowActionControls display='menu' onFire={vi.fn()} rowActions={rowActions} /></App>)
  fireEvent.click(screen.getByRole('button'))
  await screen.findByText(rowActions[0].label)
}
const said = (reason: string) => screen.queryAllByText(reason).length

describe('RowActionControls menu: one sentence above a run of the same reason', () => {
  it('three consecutive entries with one reason show it once, ABOVE them as the heading of a group', async () => {
    await openMenu([off('Restart', 'Turn it on first'), off('Scale', 'Turn it on first'), off('Scale to zero', 'Turn it on first')])
    expect(said('Turn it on first')).toBe(1)
    const heading = screen.getByText('Turn it on first')
    expect(heading.closest('.ant-dropdown-menu-item-group-title')).not.toBeNull()
    const entries = ['Restart', 'Scale', 'Scale to zero'].map((name) => screen.getByText(name, { exact: true }).closest('li')!)
    for (const li of entries) {
      expect(heading.compareDocumentPosition(li) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // read with the entry's own name by a screen reader; drawn nowhere
      expect(li.textContent).toContain('Turn it on first')
    }
  })

  it('every entry still shows its own label, greyed', async () => {
    await openMenu([off('Restart', 'Turn it on first'), off('Scale', 'Turn it on first')])
    for (const label of ['Restart', 'Scale']) {
      expect(screen.getByText(label, { exact: true }).closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
    }
  })

  it('a divider sets the group off from what is before and after it, and none at the edge of the menu', async () => {
    await openMenu([on('Open'), off('A', 'Same'), off('B', 'Same'), on('Close')])
    expect(document.querySelectorAll('.ant-dropdown-menu-item-divider').length).toBe(2)
    cleanup()
    await openMenu([off('A', 'Same'), off('B', 'Same')])
    expect(document.querySelectorAll('.ant-dropdown-menu-item-divider').length).toBe(0)
  })

  it('a different reason starts its own group, each said once', async () => {
    await openMenu([off('A', 'One'), off('B', 'One'), off('C', 'Two'), off('D', 'Two')])
    expect(said('One')).toBe(1)
    expect(said('Two')).toBe(1)
  })

  it('an enabled entry between breaks the run: single entries say their own reason, nothing is grouped', async () => {
    await openMenu([off('A', 'Same'), on('Open'), off('B', 'Same')])
    expect(said('Same')).toBe(2)
    expect(document.querySelectorAll('.ant-dropdown-menu-item-group-title').length).toBe(0)
  })

  it('a single disabled entry keeps its reason under its own label, as before', async () => {
    await openMenu([on('Open'), off('Only', 'Alone')])
    expect(said('Alone')).toBe(1)
    expect(screen.getByText('Alone').closest('li')!.textContent).toContain('Only')
  })
})
