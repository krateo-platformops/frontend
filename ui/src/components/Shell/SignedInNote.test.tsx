// @vitest-environment jsdom
/**
 * The note that says whose session an automatic sign-in opened. It stays until the person answers it (no
 * timer), is not drawn when nothing was written, and its two answers do what they say.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SIGNED_IN_NOTE_KEY, writeSignedInNote } from '../../utils/signedInNote'

import SignedInNote from './SignedInNote'

const signOut = vi.hoisted(() => vi.fn())
vi.mock('../../utils/logout', () => ({ signOut }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'https://authn.test' } } }) }))

beforeEach(() => {
  sessionStorage.clear()
  signOut.mockClear()
})
afterEach(() => { cleanup() })

describe('SignedInNote', () => {
  it('draws nothing when no sign-in wrote one', () => {
    const { container } = render(<SignedInNote />)
    expect(container.textContent).toBe('')
  })

  it('says whose session it is, and does not go away by itself', () => {
    vi.useFakeTimers()
    try {
      writeSignedInNote({ name: 'Ada Lovelace' })
      render(<SignedInNote />)
      expect(screen.getByText('You’re signed in as Ada Lovelace.')).toBeTruthy()
      vi.advanceTimersByTime(10 * 60 * 1000)
      expect(screen.getByText('You’re signed in as Ada Lovelace.')).toBeTruthy()
      expect(sessionStorage.getItem(SIGNED_IN_NOTE_KEY)).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('without a name it still says that a sign-in happened', () => {
    writeSignedInNote({ name: null })
    render(<SignedInNote />)
    expect(screen.getByText('You’re signed in.')).toBeTruthy()
  })

  it('"That\'s me" removes it for good', () => {
    writeSignedInNote({ name: 'Ada' })
    render(<SignedInNote />)
    fireEvent.click(screen.getByRole('button', { name: 'That’s me' }))
    expect(screen.queryByText(/signed in/)).toBeNull()
    expect(sessionStorage.getItem(SIGNED_IN_NOTE_KEY)).toBeNull()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('"Not you? Sign out" ends the session', () => {
    writeSignedInNote({ name: 'Ada' })
    render(<SignedInNote />)
    fireEvent.click(screen.getByRole('button', { name: 'Not you? Sign out' }))
    // Ends the session on every device: the sign-in service's address goes with it.
    expect(signOut).toHaveBeenCalledWith('/login', undefined, { authnBase: 'https://authn.test' })
    expect(sessionStorage.getItem(SIGNED_IN_NOTE_KEY)).toBeNull()
  })
})
