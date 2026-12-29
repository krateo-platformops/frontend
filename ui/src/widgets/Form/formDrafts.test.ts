// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { changedValues, draftWhen, nameOf, readDraft, removeDraft, writeDraft } from './formDrafts'

beforeEach(() => { localStorage.clear() })
afterEach(() => { localStorage.clear() })

describe('the draft kept in this browser', () => {
  it('comes back with its values and the time it was kept', () => {
    expect(writeDraft('me__ns__x', { name: 'a' }, 1_700_000_000_000)).toBe(true)
    expect(readDraft('me__ns__x')).toEqual({ savedAt: 1_700_000_000_000, values: { name: 'a' } })
  })

  it('reads a draft kept before the time was recorded, without one', () => {
    localStorage.setItem('K_draft__me__ns__x', JSON.stringify({ name: 'a' }))
    expect(readDraft('me__ns__x')).toEqual({ savedAt: undefined, values: { name: 'a' } })
  })

  it('reads nothing for a form with no draft key, or a draft that is not an object', () => {
    expect(readDraft(undefined)).toEqual({ savedAt: undefined, values: {} })
    localStorage.setItem('K_draft__me__ns__x', 'not json')
    expect(readDraft('me__ns__x').values).toEqual({})
  })

  it('is removed with its time', () => {
    writeDraft('me__ns__x', { name: 'a' }, 5)
    removeDraft('me__ns__x')
    expect(localStorage.length).toBe(0)
  })
})

describe('when it was kept', () => {
  it('says "today" for today and the date for another day', () => {
    const at = new Date(2026, 11, 5, 9, 12).getTime()
    expect(draftWhen(at, new Date(2026, 11, 5, 18, 0).getTime())).toMatch(/^today, /)
    expect(draftWhen(at, new Date(2026, 11, 7, 9, 0).getTime())).toMatch(/^(5 Dec|Dec 5)/)
  })

  it('names the year of a draft kept in another one', () => {
    const at = new Date(2026, 11, 26, 9, 12).getTime()
    expect(draftWhen(at, new Date(2027, 0, 3, 9, 0).getTime())).toMatch(/^26 Dec 2026, /)
  })
})

describe('how many values changed', () => {
  it('counts the fields that differ, by top-level key', () => {
    expect(changedValues({ a: 1, b: { c: 2 }, d: 'x' }, { a: 1, b: { c: 3 }, d: 'y' })).toBe(2)
  })

  it('takes nothing, null and "" as the same empty', () => {
    expect(changedValues({ a: '', b: null }, { a: undefined, b: undefined })).toBe(0)
  })

  it('counts a value that was cleared, and one that was added', () => {
    expect(changedValues({ a: undefined }, { a: 'x' })).toBe(1)
    expect(changedValues({ a: 'x' }, {})).toBe(1)
  })

  it('does not count the form\'s own plumbing, and counts nothing before there is a baseline', () => {
    expect(changedValues({ __owner: 'a' }, { __owner: 'b' })).toBe(0)
    expect(changedValues({ a: 1 }, null)).toBe(0)
  })

  it('counts a field the portal adds, fenced on both sides: typing the composition\'s name is a change', () => {
    expect(changedValues({ __composition_name__: 'orders-db' }, {})).toBe(1)
    expect(changedValues({ __composition_namespace__: 'a' }, { __composition_namespace__: 'b' })).toBe(1)
  })
})

describe('the name a form is creating', () => {
  it('is its name field, or metadata.name', () => {
    expect(nameOf({ name: ' orders-db ' })).toBe('orders-db')
    expect(nameOf({ metadata: { name: 'x' } })).toBe('x')
    expect(nameOf({ name: '' })).toBeUndefined()
    expect(nameOf({ name: 3 })).toBeUndefined()
  })

  it('is the portal composition form\'s name field too', () => {
    expect(nameOf({ __composition_name__: 'orders-db' })).toBe('orders-db')
  })
})
