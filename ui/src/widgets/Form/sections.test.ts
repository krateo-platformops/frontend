/**
 * The sections a form is shown in: "Name and location" holds the root's name and namespace, whether
 * they are called `name` / `namespace` or, on the portal's composition create form,
 * `__composition_name__` / `__composition_namespace__`.
 */
/* eslint-disable sort-keys/sort-keys-fix -- the keys are written in the order a schema would have them */
import { describe, expect, it } from 'vitest'

import { FRAME_FROM_SECTIONS, FRAME_TWO_SECTIONS_ABOVE, formSections, isFramed, locationKeys, nameIn } from './sections'

const text = { type: 'string' } as const

describe('Name and location', () => {
  it('holds name and namespace, in that order', () => {
    expect(locationKeys({ a: text, namespace: text, name: text }, [])).toEqual(['name', 'namespace'])
  })

  it('holds the portal composition form\'s name and namespace', () => {
    const properties = { __composition_name__: text, __composition_namespace__: text, replicas: text }
    expect(locationKeys(properties, [])).toEqual(['__composition_name__', '__composition_namespace__'])
    expect(formSections(properties, [], []).map((section) => section.id)).toEqual(['__location__', '__general__'])
  })

  it('leaves a blueprint\'s own namespace in General when the composition has its own', () => {
    expect(locationKeys({ namespace: text, __composition_name__: text, __composition_namespace__: text }, [])).toEqual(['__composition_name__', '__composition_namespace__'])
  })

  it('skips a hidden field or an object of that name', () => {
    expect(locationKeys({ name: text, namespace: { properties: { a: text }, type: 'object' } }, ['name'])).toEqual([])
  })
})

describe('the name a form is creating', () => {
  it('is its name field, the portal\'s composition name, or metadata.name', () => {
    expect(nameIn({ name: ' a ' })).toBe('a')
    expect(nameIn({ __composition_name__: 'b' })).toBe('b')
    expect(nameIn({ metadata: { name: 'c' } })).toBe('c')
    expect(nameIn({ name: '' })).toBeUndefined()
  })
})

describe('the frame threshold', () => {
  it('is three sections, or two sections with more than eight fields in all', () => {
    expect([FRAME_FROM_SECTIONS, FRAME_TWO_SECTIONS_ABOVE]).toEqual([3, 8])
    expect(isFramed(1, 40)).toBe(false)
    expect(isFramed(2, 8)).toBe(false)
    expect(isFramed(2, 9)).toBe(true)
    expect(isFramed(3, 3)).toBe(true)
  })
})
