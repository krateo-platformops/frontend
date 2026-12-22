import { compile } from 'json-schema-to-typescript'
import { describe, expect, it } from 'vitest'

import { type Json, withoutRequiredOnlyUnions } from './typeSchema'

const schema: Record<string, Json> = {
  additionalProperties: false,
  anyOf: [{ required: ['a'] }, { required: ['b'] }],
  properties: { a: { type: 'number' }, b: { type: 'string' } },
  type: 'object',
}
const typeOf = async (input: Json) => compile(input as Parameters<typeof compile>[0], 'T', { bannerComment: '' })

describe('type generator: a union of required-only branches adds no shape', () => {
  it('without the rule, every key becomes legal (the regression)', async () => {
    expect(await typeOf(schema)).toContain('[k: string]: unknown')
  })

  it('with it, the type has the declared keys only', async () => {
    const out = await typeOf(withoutRequiredOnlyUnions(schema))
    expect(out).not.toContain('[k: string]: unknown')
    expect(out).toContain('a?: number')
  })

  it('a union whose branches carry shape is kept', () => {
    const shaped: Json = { oneOf: [{ properties: { x: { type: 'string' } }, required: ['x'] }, { required: ['y'] }] }
    expect(withoutRequiredOnlyUnions(shaped)).toEqual(shaped)
  })

  it('reaches nested schemas', () => {
    expect(withoutRequiredOnlyUnions({ properties: { w: schema } })).toEqual({ properties: { w: { additionalProperties: false, properties: schema.properties, type: 'object' } } })
  })
})
