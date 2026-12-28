// @vitest-environment jsdom
/**
 * A row menu from the keyboard: ArrowDown on its button opens it and puts the focus on the first entry (Enter and Space open it too, and
 * the focus goes in as well); Escape closes it and ALWAYS brings the focus back to the button; choosing an entry brings it back BEFORE
 * the action runs, so a confirmation that is cancelled returns to the button and not to the page. A locked entry does nothing when
 * it is activated. antd's own menu does the moving (ArrowUp/ArrowDown, Home/End); its arrows skip a locked entry, which a screen reader
 * still reaches in the reading order, with its reason in the name (checked on the accessibility tree).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RowActionControls, type RowAction } from './RowActions'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

afterEach(cleanup)

const ACTIONS: RowAction[] = [
  { actionId: 'open', label: 'Open' },
  { actionId: 'audit', disabled: true, disabledReason: 'Not set up here.', label: 'Audit' },
  { actionId: 'export', label: 'Export' },
]
const button = () => screen.getByRole('button', { name: 'Row actions' })
const menuVisible = () => document.querySelector('.ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu') !== null
const focusedLabel = () => (document.activeElement?.closest('li')?.textContent ?? document.activeElement?.tagName ?? '')

const draw = (onFire = vi.fn()) => {
  render(<App><RowActionControls display='menu' onFire={onFire} rowActions={ACTIONS} /></App>)
  return onFire
}

describe('a row menu from the keyboard', () => {
  it('ArrowDown on the closed button opens it, and the focus goes to the first entry', async () => {
    draw()
    button().focus()
    fireEvent.keyDown(button(), { code: 'ArrowDown', key: 'ArrowDown', keyCode: 40 })
    await waitFor(() => { expect(menuVisible()).toBe(true) })
    await waitFor(() => { expect(focusedLabel()).toContain('Open') })
  })

  it('opened by a click (Enter and Space are clicks), the focus goes to the first entry as well', async () => {
    draw()
    button().focus()
    fireEvent.click(button())
    await waitFor(() => { expect(focusedLabel()).toContain('Open') })
  })

  it('Escape closes the menu and the focus is on the button', async () => {
    draw()
    fireEvent.click(button())
    await waitFor(() => { expect(focusedLabel()).toContain('Open') })
    fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Escape', key: 'Escape', keyCode: 27 })
    await waitFor(() => { expect(document.activeElement).toBe(button()) })
  })

  it('choosing an entry puts the focus back on the button before the action runs', async () => {
    const focusAtFire: Array<Element | null> = []
    draw(vi.fn(() => { focusAtFire.push(document.activeElement) }))
    fireEvent.click(button())
    await waitFor(() => { expect(focusedLabel()).toContain('Open') })
    act(() => { fireEvent.click(screen.getByText('Export')) })
    await waitFor(() => { expect(focusAtFire).toHaveLength(1) })
    expect(focusAtFire[0]).toBe(button())
  })

  it('a locked entry does nothing when it is clicked, and the menu stays', async () => {
    const onFire = draw()
    fireEvent.click(button())
    await waitFor(() => { expect(menuVisible()).toBe(true) })
    const locked = screen.getByText('Audit', { exact: true }).closest('li') as HTMLElement
    // antd's arrows skip a locked entry, so Enter and Space can never reach it; a click does nothing.
    fireEvent.click(locked)
    expect(onFire).not.toHaveBeenCalled()
    expect(menuVisible()).toBe(true)
    expect(locked.getAttribute('aria-disabled')).toBe('true')
  })
})
