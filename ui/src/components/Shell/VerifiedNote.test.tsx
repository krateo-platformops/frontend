// @vitest-environment jsdom
/**
 * The note above the page after a verification by full page that reopens nothing: the right words for each of the two cases, read once (a second
 * mount says nothing), closable, and nothing when nothing was written.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { PAGE_READY_CAP_MS } from '../../otel/pageReady'
import { clearResume, pendingResume, requestResume, takeResumeFor } from '../../stepup/stepUpPending'
import { VERIFIED_NOTE_KEY, writeVerifiedNote } from '../../stepup/verifiedNote'

import VerifiedNote from './VerifiedNote'

/** How many widget reads are in flight: react-query's own counting is not the subject here. */
const reads = vi.hoisted(() => ({ inFlight: 0 }))
vi.mock('@tanstack/react-query', () => ({ useIsFetching: () => reads.inFlight }))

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

  describe('back from a verification, and the action to reopen is not on the page (it was in a window that is closed now)', () => {
    const waiting = { acr: 'gold', action: { actionId: 'stop', widget: 'Table:krateo-system/who' } }
    const told = 'You’re verified. Nothing was sent yet: press the button again.'
    beforeEach(() => {
      clearResume()
      reads.inFlight = 0
      vi.useFakeTimers()
    })
    afterEach(() => {
      vi.useRealTimers()
      reads.inFlight = 0
      clearResume()
    })
    const pass = (ms: number) => {
      act(() => { vi.advanceTimersByTime(ms) })
    }

    it('says so once the page has finished loading, and keeps the action waiting: it still opens when its widget appears', () => {
      requestResume(waiting)
      render(<VerifiedNote />)
      expect(screen.queryByRole('status')).toBeNull()
      pass(1000)
      expect(screen.getByRole('status').textContent).toContain(told)
      expect(pendingResume()).not.toBeNull()
      act(() => { takeResumeFor(waiting.action.widget) })
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('a slow page: nothing is said while its widgets are still being read, so the note does not come and go', () => {
      reads.inFlight = 3
      requestResume(waiting)
      const { rerender } = render(<VerifiedNote />)
      pass(PAGE_READY_CAP_MS - 1000)
      expect(screen.queryByRole('status')).toBeNull()
      reads.inFlight = 0
      rerender(<VerifiedNote />)
      act(() => { takeResumeFor(waiting.action.widget) })
      pass(60_000)
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('a moment without reads between two widgets is not a page that has finished', () => {
      requestResume(waiting)
      const { rerender } = render(<VerifiedNote />)
      pass(500)
      reads.inFlight = 1
      rerender(<VerifiedNote />)
      pass(5000)
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('a read that never ends does not keep the person waiting for ever', () => {
      reads.inFlight = 1
      requestResume(waiting)
      render(<VerifiedNote />)
      pass(PAGE_READY_CAP_MS)
      expect(screen.getByRole('status').textContent).toContain(told)
    })

    it('says nothing when the confirmation opened by itself', () => {
      requestResume(waiting)
      render(<VerifiedNote />)
      act(() => { takeResumeFor(waiting.action.widget) })
      pass(60_000)
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('closed by the person, it stays closed', () => {
      requestResume(waiting)
      render(<VerifiedNote />)
      pass(1000)
      fireEvent.click(screen.getByRole('button', { name: /close/i }))
      pass(60_000)
      expect(screen.queryByRole('status')).toBeNull()
    })
  })
})
