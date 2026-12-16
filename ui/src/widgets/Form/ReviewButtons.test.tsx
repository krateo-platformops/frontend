// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ReviewButtons } from './ReviewButtons'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(cleanup)

const base = { busy: false, counts: { defaults: 3, set: 2 }, onBack: vi.fn(), onSubmit: vi.fn(), primaryLabel: 'Create' }

describe('ReviewButtons', () => {
  it('Back and the primary call what they were given', () => {
    const onBack = vi.fn()
    const onSubmit = vi.fn()
    render(<ReviewButtons {...base} onBack={onBack} onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('says the counts when it has them and nothing when it has none', () => {
    const { container, rerender } = render(<ReviewButtons {...base} />)
    expect(container.querySelector('[data-form-review-counts]')).not.toBeNull()
    rerender(<ReviewButtons {...base} counts={null} />)
    expect(container.querySelector('[data-form-review-counts]')).toBeNull()
  })

  it('disables Back while the write is on its way', () => {
    render(<ReviewButtons {...base} busy />)
    expect(screen.getByRole('button', { name: /back/i }).hasAttribute('disabled')).toBe(true)
  })
})
