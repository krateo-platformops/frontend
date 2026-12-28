// @vitest-environment jsdom
/**
 * A time token in an item's `tags` (`{date:2026-12-12}`) is written as the time; a tag with none is its text.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions from './Descriptions'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(cleanup)

const show = (tags: string[]) => render(<Descriptions resourcesRefs={{ items: [] }} uid='t' widget={{} as never} widgetData={{ items: [{ label: 'State', tags }] } as never} />)

describe('Descriptions tags', () => {
  it('writes a token as the time', () => {
    show(['Expired on {date:2026-12-12}', 'Ready'])
    const [first, second] = Array.from(document.querySelectorAll<HTMLElement>('.ant-tag'))
    expect(first.textContent).not.toContain('{date:')
    expect(first.querySelector('time')).toBeTruthy()
    expect(second.textContent).toBe('Ready')
    expect(second.querySelector('time')).toBeNull()
  })
})
