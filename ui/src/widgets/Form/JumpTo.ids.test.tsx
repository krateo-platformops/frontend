// @vitest-environment jsdom
/**
 * Two forms on one page can each show the "Jump to" select (a drawer form over a page form): the label of each is its own,
 * so the select is named by the right words and no id is used twice.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { JumpTo } from './JumpTo'
import type { Outline } from './outlineModel'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
afterEach(() => { cleanup() })

const outline: Outline = { items: [{ errors: 0, fields: 2, id: 'a', label: 'Section A', left: 0, state: 'plain' }] }

describe('JumpTo — two on one page', () => {
  it('each select is labelled by the words in its own area, and no id repeats', () => {
    const { container } = render(<><div data-testid='one'><JumpTo changed={new Map()} current='a' onSelect={() => undefined} outline={outline} /></div><div data-testid='two'><JumpTo changed={new Map()} current='a' onSelect={() => undefined} outline={outline} /></div></>)
    const labels = [...container.querySelectorAll('[data-form-jump] > span[id]')]
    expect(labels).toHaveLength(2)
    expect(new Set(labels.map((label) => label.id)).size).toBe(2)
    for (const jump of container.querySelectorAll('[data-form-jump]')) {
      const own = jump.querySelector('span[id]') as HTMLElement
      const select = jump.querySelector('[aria-labelledby]') as HTMLElement
      expect(select.getAttribute('aria-labelledby')).toBe(own.id)
    }
  })
})
