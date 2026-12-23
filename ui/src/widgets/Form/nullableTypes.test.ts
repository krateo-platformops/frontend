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
    const props = schema.properties as Record<string, JSONSchema4>
    expect(props.thing).toMatchObject({ [NULLABLE_KEY]: true, type: 'object' })
    expect((props.thing.properties as Record<string, JSONSchema4>).inner).toMatchObject({ [NULLABLE_KEY]: true, type: 'object' })
    expect(props.flag).toMatchObject({ [NULLABLE_KEY]: true, type: 'boolean' })
    expect(props.deep).toMatchObject({ [NULLABLE_KEY]: true, type: 'array' })
    expect(props.deep.items).toMatchObject({ [NULLABLE_KEY]: true, type: 'object' })
    expect(((props.deep.items as JSONSchema4).properties as Record<string, JSONSchema4>).leaf).toMatchObject({ [NULLABLE_KEY]: true, type: 'integer' })
    expect(props.map.additionalProperties).toMatchObject({ [NULLABLE_KEY]: true, type: 'string' })
    expect((props.one.oneOf as JSONSchema4[])[0]).toMatchObject({ [NULLABLE_KEY]: true, type: 'object' })
    expect((props.one.oneOf as JSONSchema4[])[1]).toEqual({ type: 'string' })
  })

  it('leaves a real union, and a plain type, as they are', () => {
    const schema = normalized({ properties: { either: { type: ['string', 'integer'] }, plain: { type: 'string' }, three: { type: ['string', 'integer', 'null'] } }, type: 'object' })
    const props = schema.properties as Record<string, JSONSchema4>
    expect(props.either).toEqual({ type: ['string', 'integer'] })
    expect(props.three).toEqual({ type: ['string', 'integer', 'null'] })
    expect(props.plain).toEqual({ type: 'string' })
    expect(isNullable(props.either)).toBe(false)
  })

  it('does not read data as a schema: a default or an enum that looks like one is left alone', () => {
    const schema = normalized({ properties: { a: { default: { type: ['object', 'null'] }, enum: [{ type: ['object', 'null'] }], type: 'string' } }, type: 'object' })
    expect((schema.properties as Record<string, JSONSchema4>).a.default).toEqual({ type: ['object', 'null'] })
    expect((schema.properties as Record<string, JSONSchema4>).a.enum).toEqual([{ type: ['object', 'null'] }])
  })

  it('a property that is NAMED type is a property, not a type list', () => {
    const schema = normalized({ properties: { type: { type: ['string', 'null'] } }, type: 'object' })
    expect((schema.properties as Record<string, JSONSchema4>).type).toMatchObject({ [NULLABLE_KEY]: true, type: 'string' })
  })

  it('is done once, where the schema enters the form, and a mark an author wrote is not believed', () => {
    const entered = applyFieldConfig({ properties: { a: { [NULLABLE_KEY]: true, type: 'string' }, b: { type: ['object', 'null'] } }, type: 'object' }, {}) as JSONSchema4
    const props = entered.properties as Record<string, JSONSchema4>
    expect(isNullable(props.a)).toBe(false)
    expect(props.b).toMatchObject({ [NULLABLE_KEY]: true, type: 'object' })
  })
})
