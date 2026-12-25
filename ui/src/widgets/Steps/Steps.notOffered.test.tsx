// @vitest-environment jsdom
/**
 * Steps: `hideWhenFormNotOffered` (the trail goes while a Form on the page is not offered: a checkbox's `withoutLinkResult` stands in its place).
 * A Result after a submit is another thing and does not hide it; without the field the widget is what it was.
 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { setFormNotOffered, setFormResultShown } from '../Form/resultPhase'

import Steps from './Steps'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => {
  act(() => {
    setFormNotOffered('f1', false)
    setFormResultShown('f1', false)
  })
  cleanup()
})

const items = [{ title: 'Your details' }, { title: 'Check your inbox' }, { title: 'Approved' }]
const trail = (container: HTMLElement) => container.querySelector('ol')

describe('Steps hideWhenFormNotOffered', () => {
  it('goes while a Form is not offered, and comes back with it', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, hideWhenFormNotOffered: true, items }} />)
    expect(trail(container)).not.toBeNull()
    act(() => { setFormNotOffered('f1', true) })
    expect(trail(container)).toBeNull()
    // only the phone's strip stays: nothing to read, nothing for a screen reader
    expect(container.textContent).toBe('')
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    act(() => { setFormNotOffered('f1', false) })
    expect(trail(container)).not.toBeNull()
  })

  it('without the field the trail stays', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, items }} />)
    act(() => { setFormNotOffered('f1', true) })
    expect(trail(container)).not.toBeNull()
  })

  it('a Result after a submit does not hide it', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, hideWhenFormNotOffered: true, items, resultCurrent: 1 }} />)
    act(() => { setFormResultShown('f1', true) })
    expect(trail(container)).not.toBeNull()
  })
})
