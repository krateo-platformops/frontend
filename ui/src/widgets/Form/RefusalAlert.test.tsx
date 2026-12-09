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
    render(<RefusalAlert onJump={onJump} refusal={refusal} />)
    const alert = document.querySelector('[data-form-refusal]') as HTMLElement
    fireEvent.click(within(alert).getByRole('link', { name: 'Storage size' }))
    expect(onJump).toHaveBeenCalledWith(['storage', 'size'])
  })

  it('keeps the apiserver paths out of the main text, and puts them under Details', () => {
    render(<RefusalAlert onJump={vi.fn()} refusal={refusal} />)
    const alert = document.querySelector('[data-form-refusal]') as HTMLElement
    const visible = () => [...alert.querySelectorAll('ul')].filter((list) => !list.closest('.ant-collapse'))[0].textContent
    expect(visible()).not.toContain('spec.instances')
    expect(visible()).not.toContain('spec.storage.size')
    fireEvent.click(within(alert).getByText('Details'))
    expect(within(alert).getByText('spec.storage.size')).toBeTruthy()
  })

  it('still lists the causes that matched no field, by their path, since no label stands for them', () => {
    render(<RefusalAlert onJump={vi.fn()} refusal={refusal} />)
    expect(screen.getByText('Also refused:')).toBeTruthy()
    expect(screen.getByText('metadata.labels')).toBeTruthy()
    expect(document.querySelector('[data-form-refusal]')?.textContent).toContain('label too long')
  })

  it('has no Details when no field was matched', () => {
    render(<RefusalAlert onJump={vi.fn()} refusal={{ also: [{ field: 'metadata.labels', message: 'nope' }], fields: [] }} />)
    expect(screen.queryByText('Details')).toBeNull()
  })
})
