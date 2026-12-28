// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Refusal } from './refusal'
import { RefusalAlert } from './RefusalAlert'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const refusal: Refusal = {
  also: [{ field: 'metadata.labels', message: 'label too long' }],
  fields: [
    { field: 'spec.instances', label: 'Instances', message: 'Must be 1 or more', path: ['instances'] },
    { field: 'spec.storage.size', label: 'Storage size', message: 'Required', path: ['storage', 'size'] },
  ],
}

describe('RefusalAlert', () => {
  it('links each field by its label, and the link goes to it', () => {
    const onJump = vi.fn()
    render(<RefusalAlert formId='' onJump={onJump} refusal={refusal} />)
    const alert = document.querySelector('[data-form-refusal]') as HTMLElement
    fireEvent.click(within(alert).getByRole('link', { name: 'Storage size' }))
    expect(onJump).toHaveBeenCalledWith(['storage', 'size'])
  })

  it('keeps the apiserver paths out of the main text, and puts them under Details', () => {
    render(<RefusalAlert formId='' onJump={vi.fn()} refusal={refusal} />)
    const alert = document.querySelector('[data-form-refusal]') as HTMLElement
    const visible = () => [...alert.querySelectorAll('ul')].filter((list) => !list.closest('.ant-collapse'))[0].textContent
    expect(visible()).not.toContain('spec.instances')
    expect(visible()).not.toContain('spec.storage.size')
    fireEvent.click(within(alert).getByText('Details'))
    expect(within(alert).getByText('spec.storage.size')).toBeTruthy()
  })

  it('still lists the causes that matched no field, by their path, since no label stands for them', () => {
    render(<RefusalAlert formId='' onJump={vi.fn()} refusal={refusal} />)
    expect(screen.getByText('Also refused:')).toBeTruthy()
    expect(screen.getByText('metadata.labels')).toBeTruthy()
    expect(document.querySelector('[data-form-refusal]')?.textContent).toContain('label too long')
  })

  it('has no Details when no field was matched', () => {
    render(<RefusalAlert formId='' onJump={vi.fn()} refusal={{ also: [{ field: 'metadata.labels', message: 'nope' }], fields: [] }} />)
    expect(screen.queryByText('Details')).toBeNull()
  })

  describe('a refusal no field carries', () => {
    const STATUS = 'Event "e1" is invalid: involvedObject.namespace: Invalid value: "zz-s3-ns": does not match event.namespace'
    const CAUSE = { field: 'involvedObject.namespace', message: 'Invalid value: "zz-s3-ns": does not match event.namespace' }
    const text = () => document.querySelector('[data-form-refusal]')?.textContent ?? ''

    it('one cause that the Status sentence already says: the sentence is the primary line, with no "Also refused"', () => {
      render(<RefusalAlert formId='' onJump={vi.fn()} refusal={{ also: [], fields: [], message: STATUS }} />)
      expect(text()).toContain(STATUS)
      expect(screen.queryByText('Also refused:')).toBeNull()
    })

    it('a cause the sentence does not say is "also", after the sentence', () => {
      render(<RefusalAlert formId='' onJump={vi.fn()} refusal={{ also: [{ field: 'metadata.labels', message: 'label too long' }], fields: [], message: STATUS }} />)
      expect(text()).toContain(STATUS)
      expect(screen.getAllByText('Also refused:')).toHaveLength(1)
      expect(text()).toContain('label too long')
      expect(text().indexOf(STATUS)).toBeLessThan(text().indexOf('Also refused:'))
    })

    it('no Status sentence: the first cause is said plainly and only the others are "also"', () => {
      render(<RefusalAlert formId='' onJump={vi.fn()} refusal={{ also: [CAUSE, { field: 'metadata.labels', message: 'label too long' }], fields: [] }} />)
      expect(text()).toContain(CAUSE.message)
      expect(screen.getAllByText('Also refused:')).toHaveLength(1)
      expect(text().indexOf(CAUSE.message)).toBeLessThan(text().indexOf('Also refused:'))
    })

    it('no Status sentence and one cause: no "Also refused" at all', () => {
      render(<RefusalAlert formId='' onJump={vi.fn()} refusal={{ also: [CAUSE], fields: [] }} />)
      expect(text()).toContain(CAUSE.message)
      expect(screen.queryByText('Also refused:')).toBeNull()
    })
  })
})
