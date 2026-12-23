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
    expect((screen.getByRole('button', { name: 'Try again' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows nothing for a turn that did not fail', () => {
    const { container } = render(<FailureNotice disabled={false} message={{ ...failed, failure: undefined }} onTryAgain={vi.fn()} />)
    expect(container.textContent).toBe('')
  })
})
