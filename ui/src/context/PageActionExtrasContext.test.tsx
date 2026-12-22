// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  EMPTY_ACTION_EXTRAS,
  extraText,
  MAX_KEYS,
  MAX_VALUE_LENGTH,
  RESERVED_KEYS,
  PageActionExtrasProvider,
  PageActionExtrasReset,
  usePageActionExtras,
  usePageActionExtrasWriter,
  withExtras,
  withoutExtras,
} from './PageActionExtrasContext'

afterEach(cleanup)

describe('what an action may hand the page: bounded text', () => {
  it('a string, number or boolean is kept as text; anything else as its JSON text', () => {
    expect(extraText('ok')).toBe('ok')
    expect(extraText(42)).toBe('42')
    expect(extraText(false)).toBe('false')
    expect(extraText({ a: [1, 2] })).toBe('{"a":[1,2]}')
    expect(extraText(undefined)).toBeUndefined()
  })

  it('a value is cut at the cap', () => {
    expect(extraText('x'.repeat(MAX_VALUE_LENGTH + 100))).toHaveLength(MAX_VALUE_LENGTH)
  })

  it('at most MAX_KEYS keys are kept; a key already held can still change; a key with odd characters is dropped', () => {
    const many = Object.fromEntries(Array.from({ length: MAX_KEYS + 5 }, (_, index) => [`k${index}`, 'v']))
    const held = withExtras(EMPTY_ACTION_EXTRAS, many)
    expect(Object.keys(held)).toHaveLength(MAX_KEYS)
    expect(withExtras(held, { k0: 'changed' }).k0).toBe('changed')
    expect(Object.keys(withExtras(held, { extra: 'refused' }))).toHaveLength(MAX_KEYS)
    expect(withExtras(EMPTY_ACTION_EXTRAS, { 'a b': '1', 'a/b': '2', good: '3' })).toEqual({ good: '3' })
  })

  it('the names snowplow reserves are never held: a read carrying one would be refused whole', () => {
    expect(RESERVED_KEYS).toEqual(['slice', 'error'])
    expect(withExtras(EMPTY_ACTION_EXTRAS, { error: 'x', good: '1', slice: 'y' })).toEqual({ good: '1' })
  })

  it('setting what is already held, and clearing what is not, is the same object (no render, no refetch)', () => {
    const held = withExtras(EMPTY_ACTION_EXTRAS, { a: '1' })
    expect(withExtras(held, { a: '1' })).toBe(held)
    expect(withoutExtras(held, ['nope'])).toBe(held)
    expect(withoutExtras(EMPTY_ACTION_EXTRAS)).toBe(EMPTY_ACTION_EXTRAS)
  })

  it('clearing the listed keys leaves the rest; clearing with no list drops all, to the one empty object', () => {
    const held = withExtras(EMPTY_ACTION_EXTRAS, { a: '1', b: '2' })
    expect(withoutExtras(held, ['a'])).toEqual({ b: '2' })
    expect(withoutExtras(held)).toBe(EMPTY_ACTION_EXTRAS)
  })
})

describe('the registry', () => {
  type Writer = ReturnType<typeof usePageActionExtrasWriter>
  interface State { extras: Record<string, string>; writer?: Writer }
  const Probe = ({ state }: { state: State }) => {
    state.extras = usePageActionExtras()
    state.writer = usePageActionExtrasWriter()
    return null
  }

  it('a widget reads what another set, and what was cleared reads as absent', () => {
    const state: State = { extras: {} }
    render(<PageActionExtrasProvider><Probe state={state} /></PageActionExtrasProvider>)
    expect(state.extras).toEqual({})
    act(() => { state.writer?.set({ probeOk: true }) })
    expect(state.extras).toEqual({ probeOk: 'true' })
    act(() => { state.writer?.clear(['probeOk']) })
    expect(state.extras).toEqual({})
  })

  it('outside a page (a drawer): nothing is held, setting is a no-op', () => {
    const state: State = { extras: { stale: 'x' } }
    render(<PageActionExtrasProvider><PageActionExtrasReset><Probe state={state} /></PageActionExtrasReset></PageActionExtrasProvider>)
    act(() => { state.writer?.set({ probeOk: true }) })
    expect(state.extras).toBe(EMPTY_ACTION_EXTRAS)
  })

  it('leaving the page drops them: a fresh page starts empty', () => {
    const first: State = { extras: {} }
    const page = render(<PageActionExtrasProvider><Probe state={first} /></PageActionExtrasProvider>)
    act(() => { first.writer?.set({ a: '1' }) })
    page.unmount()
    const second: State = { extras: { stale: 'x' } }
    render(<PageActionExtrasProvider><Probe state={second} /></PageActionExtrasProvider>)
    expect(second.extras).toEqual({})
  })
})
