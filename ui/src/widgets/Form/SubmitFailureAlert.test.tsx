// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { ActionFailure } from '../../hooks/actionFailure'

import { SubmitFailureAlert } from './SubmitFailureAlert'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const show = (failure: ActionFailure) => render(<SubmitFailureAlert failure={failure} />)

describe('the inline alert of a failed submit', () => {
  it('an accepted write not confirmed in time is a calm note in the form: the title, the limit, no values-kept line, no try again, no details', () => {
    show({ kind: 'unconfirmed', message: 'the awaited event did not come in time', seconds: 30 })
    const note = screen.getByRole('status')
    expect(note.textContent).toContain('Sent, but not confirmed yet')
    expect(note.textContent).toContain('no confirmation arrived within 30 seconds')
    expect(note.textContent).not.toContain('Your values are kept.')
    expect(note.textContent).not.toContain('Try again.')
    expect(screen.queryByText(/Details|Server response/)).toBeNull()
    expect(note.closest('[data-form-failure]')?.getAttribute('data-form-failure') ?? note.getAttribute('data-form-failure')).toBe('unconfirmed')
  })

  it('is an alert with a title, what to do, that the values are kept, and the raw answer one click away', () => {
    show({ kind: 'http', message: 'etcdserver: request timed out', reason: 'InternalError', status: 500 })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('The cluster had a problem')
    expect(alert.textContent).toContain('Your values are kept. Try again.')
    const toggle = screen.getByText('Server response · 500 InternalError')
    fireEvent.click(toggle)
    expect(screen.getByText('etcdserver: request timed out')).toBeTruthy()
  })

  it('a write refused before anything was sent says so, names the field behind the details, keeps the values, and does not say to try again', () => {
    show({ kind: 'unsent', message: 'The action value "spec" reads the whole form (.json), which includes the secret field "title".', reason: 'SecretExpressionError' })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Not submitted — a secret field would have left the browser')
    expect(alert.textContent).toContain('Your values are kept.')
    expect(alert.textContent).not.toContain('Try again.')
    fireEvent.click(screen.getByText('Details · SecretExpressionError'))
    expect(screen.getByText(/the secret field "title"/)).toBeTruthy()
  })

  it('puts what the form says on its own line, so a server answer with no final stop does not run into it', () => {
    show({ kind: 'http', message: 'admission webhook denied the request: the blueprint is not published', reason: 'Invalid', status: 422 })
    const lines = [...screen.getByRole('alert').querySelectorAll('p')].map((line) => line.textContent)
    expect(lines).toHaveLength(2)
    expect(lines[0]).not.toContain('Your values are kept.')
    expect(lines[1]).toBe('Your values are kept. Try again.')
  })

  it('403 names what was refused and where, and does not say to try again', () => {
    show({ kind: 'http', message: 'User "ada" cannot create resource "postgresclusters" in API group "g" in the namespace "team-payments"', reason: 'Forbidden', status: 403 })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('You can’t create postgresclusters in team-payments')
    expect(alert.textContent).toContain('Your values are kept.')
    expect(alert.textContent).not.toContain('Try again.')
  })

  it.each([
    [404, 'NotFound', 'That resource can’t be found'],
    [409, 'AlreadyExists', 'This conflicts with what’s already there'],
  ])('%s has its own title', (status, reason, title) => {
    show({ kind: 'http', message: 'x', reason, status })
    expect(screen.getByRole('alert').textContent).toContain(title)
  })

  it('a lost connection says so, and its detail is the error', () => {
    show({ kind: 'network', message: 'Failed to fetch', reason: 'TypeError', timeout: false })
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t reach the server')
    expect(screen.getByText('Details · TypeError')).toBeTruthy()
  })
})
