// @vitest-environment jsdom
/**
 * A form's own submit that is refused shows the action's `errorDetails` behind "Details" of the inline failure, ahead of the status and the
 * server's text, as the schema promises. Without it the failure reads exactly as it did.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { httpFailure } from '../../hooks/actionFailure'

import { SubmitFailureAlert } from './SubmitFailureAlert'

afterEach(cleanup)

const scrub = (text: string) => text

describe('the inline failure of a form submit and the action\'s errorDetails', () => {
  it('the help is the first thing behind Details, before the server\'s text', () => {
    const failure = httpFailure(403, { message: 'forbidden: cannot create roles', reason: 'Forbidden' }, scrub, undefined, undefined, 'Ask a platform admin to add you to the group.')
    render(<SubmitFailureAlert failure={failure} />)
    fireEvent.click(screen.getByRole('button', { name: /Response|Details|403/ }))
    const help = screen.getByTestId('form-failure-help')
    expect(help.textContent).toBe('Ask a platform admin to add you to the group.')
    const text = help.parentElement?.textContent ?? ''
    expect(text.indexOf('Ask a platform admin')).toBeLessThan(text.indexOf('cannot create roles'))
  })

  it('help without a server text still opens', () => {
    const failure = httpFailure(500, {}, scrub, undefined, undefined, 'Try again later.')
    render(<SubmitFailureAlert failure={failure} />)
    fireEvent.click(screen.getByRole('button', { name: /Response|Details|500/ }))
    expect(screen.getByTestId('form-failure-help').textContent).toBe('Try again later.')
  })

  it.each([undefined, '', '   '])('without help (%j) there is none', (help) => {
    const failure = httpFailure(403, { message: 'forbidden', reason: 'Forbidden' }, scrub, undefined, undefined, help)
    render(<SubmitFailureAlert failure={failure} />)
    fireEvent.click(screen.getByRole('button', { name: /Response|Details|403/ }))
    expect(screen.queryByTestId('form-failure-help')).toBeNull()
  })
})
