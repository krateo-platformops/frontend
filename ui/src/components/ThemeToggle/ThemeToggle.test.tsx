// @vitest-environment jsdom
/** The theme switch has ONE name, the same for assistive technology and for the tooltip: what pressing it does. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ThemeToggle from './ThemeToggle'

const harness = vi.hoisted(() => ({ mode: 'light', toggle: vi.fn() }))

vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: harness.mode, toggle: harness.toggle }) }))

afterEach(cleanup)

describe('ThemeToggle', () => {
  it('is named by the switch it offers, in light mode', () => {
    harness.mode = 'light'
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Toggle color theme' })).toBeNull()
  })

  it('and in dark mode', () => {
    harness.mode = 'dark'
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy()
  })

  it('toggles on a press', () => {
    harness.mode = 'light'
    render(<ThemeToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(harness.toggle).toHaveBeenCalledTimes(1)
  })
})
