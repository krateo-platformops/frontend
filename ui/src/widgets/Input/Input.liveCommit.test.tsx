// @vitest-environment jsdom
/** Input `commitWhileTyping`: a search box that commits to the URL once the person pauses. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import Input, { type InputWidgetData, LIVE_COMMIT_PAUSE_MS } from './Input'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const Search = () => <div data-testid='url'>{useLocation().search}</div>
const page = (widgetData: Partial<InputWidgetData>, start = '/') => (
  <MemoryRouter initialEntries={[start]}>
    <Input {...({ uid: 'u', widgetData: { placeholder: 'Search', queryParam: 'q', ...widgetData } } as unknown as WidgetProps<InputWidgetData>)} />
    <Search />
  </MemoryRouter>
)
const url = () => screen.getByTestId('url').textContent
const box = () => screen.getByPlaceholderText<HTMLInputElement>('Search')
const type = (value: string) => { fireEvent.change(box(), { target: { value } }) }
const wait = (ms: number) => {
  act(() => { vi.advanceTimersByTime(ms) })
}

describe('Input commitWhileTyping', () => {
  it('typing commits once, after the pause, not per keystroke', () => {
    render(page({ commitWhileTyping: true }))
    type('a')
    wait(100)
    type('ab')
    wait(100)
    type('abc')
    expect(url()).toBe('')
    wait(LIVE_COMMIT_PAUSE_MS - 1)
    expect(url()).toBe('')
    wait(1)
    expect(url()).toBe('?q=abc')
    wait(5 * LIVE_COMMIT_PAUSE_MS)
    expect(url()).toBe('?q=abc')
  })

  it('keeps the text, and the same box, while it commits', () => {
    render(page({ commitWhileTyping: true }))
    const before = box()
    type('abc'); wait(LIVE_COMMIT_PAUSE_MS)
    expect(box()).toBe(before)
    expect(box().value).toBe('abc')
  })

  it('Enter commits at once, and the pause then has nothing left to commit', () => {
    render(page({ commitWhileTyping: true }))
    type('abc')
    fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13 })
    expect(url()).toBe('?q=abc')
  })

  it('emptying the box resets at once', () => {
    render(page({ commitWhileTyping: true }, '/?q=abc'))
    expect(box().value).toBe('abc')
    type('')
    expect(url()).toBe('')
  })

  it('CONTROL: without it, typing commits nothing, even after a long pause; Enter does', () => {
    render(page({}))
    type('abc'); wait(10 * LIVE_COMMIT_PAUSE_MS)
    expect(url()).toBe('')
    fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13 })
    expect(url()).toBe('?q=abc')
  })
})
