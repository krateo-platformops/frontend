import { describe, expect, it } from 'vitest'

import { seedsAnUpdate, seedValues } from './seedValues'

const DEFAULTS = { replicas: 1, storage: { class: 'fast', size: '10Gi' }, tags: ['a', 'b'] }

describe('the values a form is seeded with, on a create', () => {
  it('keeps the schema’s other defaults inside an object the initial values carry', () => {
    expect(seedValues(DEFAULTS, { storage: { size: '20Gi' } }, true)).toEqual({ replicas: 1, storage: { class: 'fast', size: '20Gi' }, tags: ['a', 'b'] })
  })

  it('goes down as many levels as there are', () => {
    expect(seedValues({ a: { b: { c: 1, d: 2 } } }, { a: { b: { c: 9 } } }, true)).toEqual({ a: { b: { c: 9, d: 2 } } })
  })

  it('never brings a default back over a value that was given empty', () => {
    expect(seedValues(DEFAULTS, { storage: { class: '' } }, true)).toEqual({ replicas: 1, storage: { class: '', size: '10Gi' }, tags: ['a', 'b'] })
    expect(seedValues(DEFAULTS, { replicas: 0 }, true).replicas).toBe(0)
    expect(seedValues(DEFAULTS, { storage: null }, true).storage).toBeNull()
  })

  it('replaces a list whole, never merges it: a list entry that was deleted stays deleted', () => {
    expect(seedValues(DEFAULTS, { tags: ['b'] }, true).tags).toEqual(['b'])
    expect(seedValues(DEFAULTS, { tags: [] }, true).tags).toEqual([])
  })

  it('leaves its inputs alone', () => {
    const given = { storage: { size: '20Gi' } }
    seedValues(DEFAULTS, given, true)
    expect(given).toEqual({ storage: { size: '20Gi' } })
    expect(DEFAULTS.storage).toEqual({ class: 'fast', size: '10Gi' })
  })
})

describe('the values a form is seeded with, on an edit', () => {
  it('is what it always was: an object the resource carries replaces the default object, so nothing it never had is written', () => {
    expect(seedValues(DEFAULTS, { storage: { size: '20Gi' } }, false)).toEqual({ replicas: 1, storage: { size: '20Gi' }, tags: ['a', 'b'] })
  })
})

describe('which writes are an edit', () => {
  const refs = { items: [{ id: 'create', verb: 'POST' }, { id: 'save', verb: 'PATCH' }, { id: 'swap', verb: 'PUT' }] }
  const actions = { rest: [{ headers: [], id: 'create', resourceRefId: 'create', type: 'rest' as const }, { headers: [], id: 'save', resourceRefId: 'save', type: 'rest' as const }, { headers: [], id: 'swap', resourceRefId: 'swap', type: 'rest' as const }] }

  it('is one when the action the form submits patches or puts', () => {
    expect(seedsAnUpdate({ actions, resourcesRefs: refs, submitActionId: 'save' })).toBe(true)
    expect(seedsAnUpdate({ actions, resourcesRefs: refs, submitActionId: 'swap' })).toBe(true)
  })

  it('is not one when it posts, or when there is nothing to tell', () => {
    expect(seedsAnUpdate({ actions, resourcesRefs: refs, submitActionId: 'create' })).toBe(false)
    expect(seedsAnUpdate({ actions, resourcesRefs: refs, submitPost: { path: '/x' } })).toBe(false)
    expect(seedsAnUpdate({ actions: undefined, resourcesRefs: undefined })).toBe(false)
  })

  it('looks at the action the selector falls back to, and at every action the selector can pick', () => {
    const selector = { default: 'create', field: 'where', map: { remote: 'save' } }
    expect(seedsAnUpdate({ actions, resourcesRefs: refs, submitActionId: 'create', submitActionSelector: selector })).toBe(true)
  })
})
