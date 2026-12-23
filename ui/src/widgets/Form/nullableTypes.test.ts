import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import { NULLABLE_KEY } from './fieldKeys'
import { isNullable, normalizeNullableTypes } from './nullableTypes'

const normalized = (schema: Record<string, unknown>): JSONSchema4 => {
  const copy = structuredClone(schema) as JSONSchema4
  normalizeNullableTypes(copy)
  return copy
}

describe('a type written "this or null"', () => {
  it('becomes that type with the mark, at every depth a schema nests', () => {
    const schema = normalized({
      properties: {
        deep: { items: { properties: { leaf: { type: ['integer', 'null'] } }, type: ['object', 'null'] }, type: ['array', 'null'] },
        flag: { type: ['null', 'boolean'] },
        map: { additionalProperties: { type: ['string', 'null'] }, type: ['object', 'null'] },
        one: { oneOf: [{ type: ['object', 'null'] }, { type: 'string' }] },
        thing: { properties: { inner: { type: ['object', 'null'] } }, type: ['object', 'null'] },
      },
      type: 'object',
    })
    const p = schema.properties as Record<string, JSONSchema4>
    expect(p.thing).toMatchObject({ type: 'object', [NULLABLE_KEY]: true })
    expect((p.thing.properties as Record<string, JSONSchema4>).inner).toMatchObject({ type: 'object', [NULLABLE_KEY]: true })
    expect(p.flag).toMatchObject({ type: 'boolean', [NULLABLE_KEY]: true })
    expect(p.deep).toMatchObject({ type: 'array', [NULLABLE_KEY]: true })
    expect(p.deep.items).toMatchObject({ type: 'object', [NULLABLE_KEY]: true })
    expect(((p.deep.items as JSONSchema4).properties as Record<string, JSONSchema4>).leaf).toMatchObject({ type: 'integer', [NULLABLE_KEY]: true })
    expect(p.map.additionalProperties).toMatchObject({ type: 'string', [NULLABLE_KEY]: true })
    expect((p.one.oneOf as JSONSchema4[])[0]).toMatchObject({ type: 'object', [NULLABLE_KEY]: true })
    expect((p.one.oneOf as JSONSchema4[])[1]).toEqual({ type: 'string' })
  })

  it('leaves a real union, and a plain type, as they are', () => {
    const schema = normalized({ properties: { either: { type: ['string', 'integer'] }, three: { type: ['string', 'integer', 'null'] }, plain: { type: 'string' } }, type: 'object' })
    const p = schema.properties as Record<string, JSONSchema4>
    expect(p.either).toEqual({ type: ['string', 'integer'] })
    expect(p.three).toEqual({ type: ['string', 'integer', 'null'] })
    expect(p.plain).toEqual({ type: 'string' })
    expect(isNullable(p.either)).toBe(false)
  })

  it('does not read data as a schema: a default or an enum that looks like one is left alone', () => {
    const schema = normalized({ properties: { a: { default: { type: ['object', 'null'] }, enum: [{ type: ['object', 'null'] }], type: 'string' } }, type: 'object' })
    expect((schema.properties as Record<string, JSONSchema4>).a.default).toEqual({ type: ['object', 'null'] })
    expect((schema.properties as Record<string, JSONSchema4>).a.enum).toEqual([{ type: ['object', 'null'] }])
  })

  it('a property that is NAMED type is a property, not a type list', () => {
    const schema = normalized({ properties: { type: { type: ['string', 'null'] } }, type: 'object' })
    expect((schema.properties as Record<string, JSONSchema4>).type).toMatchObject({ type: 'string', [NULLABLE_KEY]: true })
  })

  it('is done once, where the schema enters the form, and a mark an author wrote is not believed', () => {
    const entered = applyFieldConfig({ properties: { a: { [NULLABLE_KEY]: true, type: 'string' }, b: { type: ['object', 'null'] } }, type: 'object' } as JSONSchema4, {}) as JSONSchema4
    const p = entered.properties as Record<string, JSONSchema4>
    expect(isNullable(p.a)).toBe(false)
    expect(p.b).toMatchObject({ type: 'object', [NULLABLE_KEY]: true })
  })
})
