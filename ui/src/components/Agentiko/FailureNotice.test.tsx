// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FailureNotice } from './FailureNotice'
import type { AgentikoMessage } from './types'

afterEach(cleanup)

const failed: AgentikoMessage = { createdAt: 1, failure: { brokeOff: false, message: 'Agentiko could not be reached.' }, id: 'a', role: 'assistant', text: 'so far' }

describe('FailureNotice', () => {
  it('says what happened and asks the question again with Try again', () => {
    const again = vi.fn()
    render(<FailureNotice disabled={false} message={failed} onTryAgain={again} />)
    expect(screen.getByRole('alert').textContent).toContain('Agentiko could not be reached.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(again).toHaveBeenCalledTimes(1)
  })

  it('cannot be pressed while another turn is streaming', () => {
    render(<FailureNotice disabled message={failed} onTryAgain={vi.fn()} />)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' }).disabled).toBe(true)
  })

  it('shows nothing for a turn that did not fail', () => {
    const { container } = render(<FailureNotice disabled={false} message={{ ...failed, failure: undefined }} onTryAgain={vi.fn()} />)
    expect(container.textContent).toBe('')
  })

  it('a double click sends one question: the button is spent at the first press', () => {
    const again = vi.fn()
    render(<FailureNotice disabled={false} message={failed} onTryAgain={again} />)
    const button = screen.getByRole('button', { name: 'Try again' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(again).toHaveBeenCalledTimes(1)
  })

  it('a session that has ended offers Sign in again, not a second failure', () => {
    const again = vi.fn()
    const signIn = vi.fn()
    render(<FailureNotice disabled={false} message={{ ...failed, failure: { brokeOff: false, message: 'Your session is no longer valid. Sign in again.', status: 401 } }} onSignIn={signIn} onTryAgain={again} />)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(signIn).toHaveBeenCalledTimes(1)
    expect(again).not.toHaveBeenCalled()
  })

  it('says that what the turn already did stays done, and keeps the technical words behind Details', () => {
    const withActions: AgentikoMessage = { ...failed, actions: [{ label: 'applied the change', readOnly: false, verb: 'apply' }], failure: { brokeOff: false, details: '-32603', message: 'Agentiko did not answer. Try again in a moment.' } }
    render(<FailureNotice disabled={false} message={withActions} onTryAgain={vi.fn()} />)
    const notice = screen.getByRole('alert')
    expect(notice.textContent).toContain('What the answer above already did stays done')
    expect(notice.querySelector('details summary')?.textContent).toBe('Details')
    expect(notice.querySelector('details code')?.textContent).toBe('-32603')
    // the sentence itself carries nothing technical
    expect(notice.querySelector('.ant-alert-title, .ant-alert-message')?.textContent).not.toContain('32603')
  })

  it('offers nothing to press on an old failure (no handler)', () => {
    render(<FailureNotice disabled={false} message={failed} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a failure marked final has no Try again', () => {
    render(<FailureNotice disabled={false} message={{ ...failed, failure: { brokeOff: false, message: 'Agentiko couldn’t take this question.', noRetry: true, status: 422 } }} onTryAgain={vi.fn()} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
