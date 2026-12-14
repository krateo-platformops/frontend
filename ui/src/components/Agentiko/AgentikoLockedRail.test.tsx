// @vitest-environment jsdom
/** The locked rail: Activate licence stays, and "Ask your administrator" gives a note to copy; what stays free is said. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AgentikoLockedRail from './AgentikoLockedRail'

afterEach(cleanup)

describe('AgentikoLockedRail', () => {
  it('offers both Activate licence and Ask your administrator, and says the rest of the portal stays available', () => {
    render(<AgentikoLockedRail onClose={vi.fn()} open sheet={false} width={380} />)
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ask your administrator' }).getAttribute('aria-expanded')).toBe('false')
    expect(document.body.textContent).toContain('The rest of the portal is open source and stays fully available.')
  })

  it('opens a note the person can send, and copies it', () => {
    document.execCommand = vi.fn(() => true)
    render(<AgentikoLockedRail onClose={vi.fn()} open sheet={false} width={380} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask your administrator' }))
    const card = screen.getByTestId('agentiko-ask-admin')
    expect(card.textContent).toContain('could you enable Agentiko on our platform?')
    expect(card.textContent).toContain('https://')
    fireEvent.click(screen.getByRole('button', { name: 'Copy note' }))
    expect(screen.getByRole('button', { name: 'Note copied' })).toBeTruthy()
  })
})
