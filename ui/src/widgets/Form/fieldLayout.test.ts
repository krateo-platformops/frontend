import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import { isShortField, layoutRows, MAX_ROW, SHORT_DESCRIPTION } from './fieldLayout'

const entries = (properties: Record<string, JSONSchema4>) => Object.entries(properties)
const keysOf = (rows: Array<Array<[string, JSONSchema4]>>) => rows.map((row) => row.map(([key]) => key))

describe('isShortField: decided by the shape of the schema, never by the name', () => {
  it('a string, a number, an integer and a boolean with a brief description are short', () => {
    expect(isShortField('a', { type: 'string' })).toBe(true)
    expect(isShortField('a', { description: 'Number of instances.', type: 'integer' })).toBe(true)
    expect(isShortField('a', { type: 'number' })).toBe(true)
    expect(isShortField('a', { type: 'boolean' })).toBe(true)
  })

  it('an enum or labelled options with few entries is short, with many it is not', () => {
    expect(isShortField('a', { enum: ['x', 'y', 'z'], type: 'string' })).toBe(true)
    expect(isShortField('a', { oneOf: [{ const: 'x', title: 'X' }, { const: 'y', title: 'Y' }], type: 'string' })).toBe(true)
    expect(isShortField('a', { enum: Array.from({ length: 9 }, (_, i) => `v${i}`), type: 'string' })).toBe(false)
  })

  it('a long description, a long title or a long help text makes a field long', () => {
    expect(isShortField('a', { description: 'x'.repeat(SHORT_DESCRIPTION + 1), type: 'string' })).toBe(false)
    expect(isShortField('a', { description: 'x'.repeat(SHORT_DESCRIPTION), type: 'string' })).toBe(true)
    expect(isShortField('a', { description: 'two\nlines', type: 'string' })).toBe(false)
    expect(isShortField('a', { title: 'A title that is far too long for half a row', type: 'string' })).toBe(false)
    expect(isShortField('a', { __krateoHelp: 'h'.repeat(SHORT_DESCRIPTION + 1), type: 'string' } as JSONSchema4)).toBe(false)
  })

  it('a text area, a list, a map, an object and a checkbox are never short', () => {
    expect(isShortField('a', { __krateoTextarea: {}, type: 'string' } as JSONSchema4)).toBe(false)
    expect(isShortField('a', { items: { type: 'string' }, type: 'array' })).toBe(false)
    expect(isShortField('a', { additionalProperties: { type: 'string' }, type: 'object' })).toBe(false)
    expect(isShortField('a', { properties: { b: { type: 'string' } }, type: 'object' })).toBe(false)
    expect(isShortField('a', { __krateoCheckbox: {}, type: 'boolean' } as JSONSchema4)).toBe(false)
  })

  it('the key of a field plays no part: a field called "description" is as short as its schema says', () => {
    expect(isShortField('description', { type: 'string' })).toBe(true)
    expect(isShortField('cpu', { __krateoTextarea: {}, type: 'string' } as JSONSchema4)).toBe(false)
  })
})

describe('layoutRows: automatic pairing', () => {
  const short = { type: 'string' } as JSONSchema4
  const long = { __krateoTextarea: {}, type: 'string' } as JSONSchema4

  it('pairs adjacent short fields two to a row, in order, and leaves an odd one alone', () => {
    expect(keysOf(layoutRows(entries({ a: short, b: short, c: short, d: short, e: short })))).toEqual([['a', 'b'], ['c', 'd'], ['e']])
  })

  it('a long field takes its own row and separates the short fields around it', () => {
    expect(keysOf(layoutRows(entries({ a: short, b: short, c: long, d: short, e: long, f: short, g: short })))).toEqual([['a', 'b'], ['c'], ['d'], ['e'], ['f', 'g']])
  })

  it('pairs nothing when pairing is off (a list row)', () => {
    expect(keysOf(layoutRows(entries({ a: short, b: short }), false))).toEqual([['a'], ['b']])
  })
})

describe('layoutRows: fieldLayout', () => {
  const schema: JSONSchema4 = {
    properties: {
      cpu: { type: 'string' },
      description: { type: 'string' },
      memory: { type: 'string' },
      name: { type: 'string' },
      namespace: { type: 'string' },
      note: { type: 'string' },
    },
    type: 'object',
  }
  const rowsFor = (fieldLayout: unknown, node: JSONSchema4 | undefined = schema) => {
    const configured = applyFieldConfig(node, { fieldLayout }) as JSONSchema4
    return keysOf(layoutRows(entries(configured.properties as Record<string, JSONSchema4>)))
  }

  it('without fieldLayout every short field pairs: the new default', () => {
    expect(rowsFor(undefined)).toEqual([['cpu', 'description'], ['memory', 'name'], ['namespace', 'note']])
  })

  it('forces a field full width: the rest pair among themselves around it', () => {
    expect(rowsFor([{ fields: ['description'] }])).toEqual([['cpu'], ['description'], ['memory', 'name'], ['namespace', 'note']])
  })

  it('forces a pairing, placed where its first field stands, and pulls the other field to it', () => {
    expect(rowsFor([{ fields: ['cpu', 'memory'] }])).toEqual([['cpu', 'memory'], ['description', 'name'], ['namespace', 'note']])
    expect(rowsFor([{ fields: ['memory', 'cpu'] }])).toEqual([['cpu', 'memory'], ['description', 'name'], ['namespace', 'note']])
  })

  it('a field belongs to the first entry naming it, and a name that is no field is ignored', () => {
    // memory is cpu's; note and name are each the only field their entry claims, so each is a row alone
    expect(rowsFor([{ fields: ['cpu', 'memory'] }, { fields: ['memory', 'note'] }, { fields: ['nothing', 'name'] }])).toEqual([['cpu', 'memory'], ['description'], ['name'], ['namespace'], ['note']])
  })

  it('holds at most three fields on a row', () => {
    const wide: JSONSchema4 = { properties: Object.fromEntries(['a', 'b', 'c', 'd'].map((key) => [key, { type: 'string' }])), type: 'object' }
    expect(MAX_ROW).toBe(3)
    expect(rowsFor([{ fields: ['a', 'b', 'c', 'd'] }], wide)).toEqual([['a', 'b', 'c'], ['d']])
  })

  it('reaches a nested field by its dotted path, and an incoming schema cannot carry the internal key', () => {
    const nested: JSONSchema4 = { properties: { limits: { properties: { cpu: { type: 'string' }, memory: { type: 'string' }, pods: { type: 'string' } }, type: 'object' } }, type: 'object' }
    const configured = applyFieldConfig(nested, { fieldLayout: [{ fields: ['limits.pods', 'limits.cpu'] }] }) as JSONSchema4
    expect(keysOf(layoutRows(entries(configured.properties?.limits.properties as Record<string, JSONSchema4>)))).toEqual([['cpu', 'pods'], ['memory']])
    const forged = applyFieldConfig({ properties: { a: { __krateoLayoutRow: 0, type: 'string' } as JSONSchema4, b: { type: 'string' } }, type: 'object' }, {}) as JSONSchema4
    expect(JSON.stringify(forged)).not.toContain('__krateoLayoutRow')
  })
})
