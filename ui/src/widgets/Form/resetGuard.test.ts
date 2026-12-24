import { describe, expect, it } from 'vitest'

import { nothingToReset } from './resetGuard'

describe('nothingToReset: a Reset is greyed only when the form has no field it could reset', () => {
  it('a schema with no property at all has nothing to reset (a form refused because its values could not be read)', () => {
    expect(nothingToReset({ hasItems: false, hide: [], properties: {} })).toBe(true)
  })

  it('a schema whose every property is hidden has nothing to reset', () => {
    expect(nothingToReset({ hasItems: false, hide: ['a', 'b'], properties: { a: { type: 'string' }, b: { type: 'string' } } })).toBe(true)
  })

  it('a schema with one field that is shown has something to reset', () => {
    expect(nothingToReset({ hasItems: false, hide: ['a'], properties: { a: { type: 'string' }, b: { type: 'string' } } })).toBe(false)
  })

  it('a composable form (its fields are child widgets) is never judged by its schema', () => {
    expect(nothingToReset({ hasItems: true, hide: [], properties: {} })).toBe(false)
    expect(nothingToReset({ hasItems: true, hide: [], properties: undefined })).toBe(false)
  })

  it('no schema and no items is not this guard\'s to say: the form already says it has nothing to render', () => {
    expect(nothingToReset({ hasItems: false, hide: [], properties: undefined })).toBe(false)
  })
})
