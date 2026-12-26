// @vitest-environment jsdom
/**
 * The note above the page after a verification by full page that reopens nothing: the right words for each of the two cases, read once (a second
 * mount says nothing), closable, and nothing when nothing was written.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { setLocale } from '../../i18n'
import { VERIFIED_NOTE_KEY, writeVerifiedNote } from '../../stepup/verifiedNote'

import VerifiedNote from './VerifiedNote'

beforeEach(() => { sessionStorage.clear() })
afterEach(() => { cleanup() })

describe('VerifiedNote', () => {
  it('draws nothing when nothing was written', () => {
    const { container } = render(<VerifiedNote />)
    expect(container.textContent).toBe('')
  })

  it('from a form: says that nothing was sent and that what was entered was not kept', () => {
    writeVerifiedNote('form')
    render(<VerifiedNote />)
    expect(screen.getByRole('status').textContent).toContain('You’re verified, but nothing was sent and what you entered was not kept. Fill it in again and send it.')
  })

  it('with nothing to reopen and no form: says to press the button again', () => {
    writeVerifiedNote('again')
    render(<VerifiedNote />)
    expect(screen.getByRole('status').textContent).toContain('You’re verified. Nothing was sent yet: press the button again.')
  })

  it('in Italian', async () => {
    await setLocale('it')
    try {
      writeVerifiedNote('again')
      render(<VerifiedNote />)
      expect(screen.getByRole('status').textContent).toContain('Verifica completata. Non è ancora stato inviato nulla: premi di nuovo il pulsante.')
    } finally {
      await setLocale('en')
    }
  })

  it('is read once: a second mount (a reload) says nothing; it stays until closed', () => {
    writeVerifiedNote('form')
    const first = render(<VerifiedNote />)
    expect(sessionStorage.getItem(VERIFIED_NOTE_KEY)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
    first.unmount()
    const second = render(<VerifiedNote />)
    expect(second.container.textContent).toBe('')
  })

  it('closes', () => {
    writeVerifiedNote('form')
    render(<VerifiedNote />)
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('ignores anything that is not one of the two words', () => {
    sessionStorage.setItem(VERIFIED_NOTE_KEY, 'whatever')
    const { container } = render(<VerifiedNote />)
    expect(container.textContent).toBe('')
  })
})
