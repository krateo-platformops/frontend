// @vitest-environment jsdom
/** A saved Theme that fixes the mode makes the header switch dead (a switch to the other mode is put back at once): it is not drawn at all. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ThemeToggle from './ThemeToggle'

const harness = vi.hoisted(() => ({ locked: true }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'dark', modeLocked: harness.locked, toggle: vi.fn() }) }))

afterEach(cleanup)

describe('ThemeToggle with a mode the Theme fixes', () => {
  it('draws nothing', () => {
    harness.locked = true
    const { container } = render(<ThemeToggle />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.innerHTML).toBe('')
  })
  it('with the mode open it is the switch it always was', () => {
    harness.locked = false
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy()
  })
})
