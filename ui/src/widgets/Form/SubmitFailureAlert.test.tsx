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
  it('is an alert with a title, what to do, that the values are kept, and the raw answer one click away', () => {
    show({ kind: 'http', message: 'etcdserver: request timed out', reason: 'InternalError', status: 500 })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('The cluster had a problem')
    expect(alert.textContent).toContain('Your values are kept. Try again.')
    const toggle = screen.getByText('Server response · 500 InternalError')
    fireEvent.click(toggle)
    expect(screen.getByText('etcdserver: request timed out')).toBeTruthy()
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
  it('an awaited event that did not come says the values were sent and kept, and not to just try again', () => {
    show({ kind: 'event', message: 'Timeout waiting for event Ready', reason: 'Ready', seconds: 30 })
    const alert = screen.getByRole('alert')
    expect(alert.getAttribute('data-form-failure')).toBe('event')
    expect(alert.textContent).toContain('Sent, but not confirmed yet')
    expect(alert.textContent).toContain('Your values are kept.')
    expect(alert.textContent).not.toContain('Try again.')
  })
})
