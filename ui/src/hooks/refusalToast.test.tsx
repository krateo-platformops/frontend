// @vitest-environment jsdom
/** A refused write's toast in plain words: one sentence, the technical facts behind "Details". */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { refusalSentence, refusalToast } from './refusalToast'

afterEach(cleanup)

const refusal = { description: 'forbidden: User cannot patch deployments in namespace "x"', message: '403 - Forbidden' }
const body = { message: refusal.description, reason: 'Forbidden' }
const identity = (text: string) => text

describe('refusalToast', () => {
  it('a 401 or 403 is "no permission", anything else "did not go through"', () => {
    expect(refusalSentence(403)).toBe('You do not have permission to do this. Ask an administrator for access.')
    expect(refusalSentence(401)).toBe(refusalSentence(403))
    expect(refusalSentence(500)).toBe('That did not go through. Try again, and ask an administrator if it keeps happening.')
  })

  it('the sentence is the main text and the status and server message sit behind Details', () => {
    const toast = refusalToast(403, body, identity, undefined, refusal)
    expect(toast.message).toBe('Not done')
    render(<>{toast.description}</>)
    const shown = screen.getByTestId('plain-refusal')
    expect(shown.querySelector('p')!.textContent).toBe('You do not have permission to do this. Ask an administrator for access.')
    expect(shown.querySelector('p')!.textContent).not.toContain('forbidden:')
    expect(shown.textContent).toContain('Details')
    expect(shown.textContent).not.toContain('403 - Forbidden')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(shown.textContent).toContain('403 - Forbidden')
    expect(shown.textContent).toContain('User cannot patch deployments')
  })

  it('the action\'s own errorMessage is the sentence', () => {
    const toast = refusalToast(403, body, identity, 'Only owners can scale this.', { ...refusal, description: 'Only owners can scale this.' })
    render(<>{toast.description}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe('Only owners can scale this.')
  })

  it('the server text is scrubbed like everywhere else', () => {
    const toast = refusalToast(400, { message: 'token abc123 rejected' }, (text) => text.replace('abc123', '***'), undefined, refusal)
    render(<>{toast.description}</>)
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal').textContent).toContain('token *** rejected')
    expect(screen.getByTestId('plain-refusal').textContent).not.toContain('abc123')
  })

  it('a permission refusal names the resource and namespace when the write\'s target is known', () => {
    expect(refusalSentence(403, { namespace: 'krateo-system', resource: 'deployments', verb: 'PATCH' }))
      .toBe('You do not have permission to change deployments in krateo-system. Ask an administrator for access.')
    expect(refusalSentence(403, { namespace: 'krateo-system', resource: 'deployments', verb: 'DELETE' }))
      .toBe('You do not have permission to delete deployments in krateo-system. Ask an administrator for access.')
    expect(refusalSentence(401, { namespace: '', resource: 'namespaces', verb: 'POST' }))
      .toBe('You do not have permission to create namespaces. Ask an administrator for access.')
  })

  it('without a resource, or for a refusal that is not about permission, the sentence is the generic one', () => {
    expect(refusalSentence(403, { namespace: 'krateo-system', resource: '' })).toBe(refusalSentence(403))
    expect(refusalSentence(403, {})).toBe(refusalSentence(403))
    expect(refusalSentence(500, { namespace: 'krateo-system', resource: 'deployments' })).toBe(refusalSentence(500))
  })

  it('the toast carries the named sentence', () => {
    const toast = refusalToast(403, body, identity, undefined, refusal, { namespace: 'krateo-system', resource: 'deployments', verb: 'PUT' })
    render(<>{toast.description}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe('You do not have permission to change deployments in krateo-system. Ask an administrator for access.')
  })

  it('the action\'s errorDetails is the first thing behind Details, ahead of the status and the server\'s text', () => {
    const toast = refusalToast(403, body, identity, undefined, refusal, undefined, 'Ask an owner of the namespace to add you to the admins group.')
    render(<>{toast.description}</>)
    const shown = screen.getByTestId('plain-refusal')
    expect(shown.querySelector('p')!.textContent).toBe('You do not have permission to do this. Ask an administrator for access.')
    expect(shown.textContent).not.toContain('add you to the admins group')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    const text = shown.textContent ?? ''
    expect(screen.getByTestId('plain-refusal-help').textContent).toBe('Ask an owner of the namespace to add you to the admins group.')
    expect(text.indexOf('add you to the admins group')).toBeLessThan(text.indexOf('403 - Forbidden'))
    expect(text).toContain('User cannot patch deployments')
  })

  it('without errorDetails, or with a blank one, Details is exactly what it was', () => {
    for (const help of [undefined, '', '   ']) {
      cleanup()
      const toast = refusalToast(403, body, identity, undefined, refusal, undefined, help)
      render(<>{toast.description}</>)
      fireEvent.click(screen.getByRole('button', { name: /Details/ }))
      expect(screen.queryByTestId('plain-refusal-help')).toBeNull()
      expect(screen.getByTestId('plain-refusal').textContent).toContain('403 - Forbidden')
    }
  })

  it('errorDetails is drawn as text, never as markup', () => {
    const toast = refusalToast(403, body, identity, undefined, refusal, undefined, '<img src=x onerror=alert(1)>')
    render(<>{toast.description}</>)
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal-help').textContent).toBe('<img src=x onerror=alert(1)>')
    expect(screen.getByTestId('plain-refusal').querySelector('img')).toBeNull()
  })
})
