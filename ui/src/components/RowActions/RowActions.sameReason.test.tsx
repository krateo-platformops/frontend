// @vitest-environment jsdom
/**
 * A row menu whose entries are disabled for the same reason says it once. Three actions that wait for one setting read that sentence
 * under the last of them, not three times; entries with another reason, and enabled ones, break the run.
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

describe('RowActionControls menu: one sentence for a run of the same reason', () => {
  it('three consecutive entries with one reason show it once, under the last', async () => {
    await openMenu([off('Restart', 'Turn it on first'), off('Scale', 'Turn it on first'), off('Scale to zero', 'Turn it on first')])
    expect(said('Turn it on first')).toBe(1)
    expect(screen.getByText('Turn it on first').closest('li')!.textContent).toContain('Scale to zero')
  })

  it('every entry still shows its own label, greyed', async () => {
    await openMenu([off('Restart', 'Turn it on first'), off('Scale', 'Turn it on first')])
    for (const label of ['Restart', 'Scale']) {
      expect(screen.getByText(label, { exact: false }).closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
    }
  })

  it('a different reason starts its own run, each said once', async () => {
    await openMenu([off('A', 'One'), off('B', 'One'), off('C', 'Two'), off('D', 'Two')])
    expect(said('One')).toBe(1)
    expect(said('Two')).toBe(1)
  })

  it('an enabled entry between breaks the run: the reason is said on each side', async () => {
    await openMenu([off('A', 'Same'), on('Open'), off('B', 'Same')])
    expect(said('Same')).toBe(2)
  })

  it('a single disabled entry says its reason', async () => {
    await openMenu([on('Open'), off('Only', 'Alone')])
    expect(said('Alone')).toBe(1)
  })
})
