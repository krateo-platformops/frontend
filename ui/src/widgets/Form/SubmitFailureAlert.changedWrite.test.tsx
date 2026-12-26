// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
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
const lines = () => [...document.querySelectorAll('p')].map((line) => line.textContent)

describe('a save that sends only what changed, told inside the form', () => {
  it('nothing to save: a calm notice, not an error, and no "values are kept" line', () => {
    show({ kind: 'nothing', message: '' })
    const notice = screen.getByRole('status')
    expect(notice.textContent).toContain('Nothing to save')
    expect(notice.textContent).toContain('No field differs from what is saved.')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(lines()).toEqual(['No field differs from what is saved.'])
  })

  it('somebody else changed one field: it names the field and what it is now, and says the person\'s value is still there', () => {
    show({ fields: [{ field: 'Replicas', value: '5' }], kind: 'changed-elsewhere', message: '', more: 0 })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Nothing was saved')
    expect(lines()).toEqual(['Someone else set Replicas to 5 while you were editing. Your value is still in the form; save again to replace it.'])
  })

  it('a long value or a list is not said: only the field is', () => {
    show({ fields: [{ field: 'Hosts' }], kind: 'changed-elsewhere', message: '', more: 0 })
    expect(lines()).toEqual(['Someone else changed Hosts while you were editing. Your value is still in the form; save again to replace it.'])
  })

  it('several fields: they are listed, at most three, and the rest counted', () => {
    show({ fields: [{ field: 'A' }, { field: 'B' }, { field: 'C' }], kind: 'changed-elsewhere', message: '', more: 2 })
    expect(lines()[0]).toBe('Someone else changed these fields while you were editing: A, B, C and 2 more. Your values are still in the form; save again to replace them.')
  })
})
