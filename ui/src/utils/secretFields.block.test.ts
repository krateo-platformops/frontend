import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { applyFieldConfig } from '../widgets/Form/fieldConfig'

import { isSecretSchemaNode, maskSecretPaths, omitSecretPaths, secretFieldPaths, secretValuesOf } from './secretFields'

const SCHEMA = {
  properties: {
    auth: { properties: { pin: { type: 'integer' }, token: { type: 'string' } }, type: 'object', writeOnly: true },
    extra: { additionalProperties: { type: 'string' }, type: 'object', writeOnly: true },
    name: { type: 'string' },
    users: { items: { properties: { key: { type: 'string' } }, type: 'object', writeOnly: true }, type: 'array' },
  },
  type: 'object',
} as unknown as JSONSchema4

const VALUES = { auth: { pin: 4321, token: 't0ken-value' }, extra: { one: 'extra-value' }, name: 'orders', users: [{ key: 'user-value' }] }

describe('a block marked writeOnly', () => {
  it('is a secret path as a whole: an object, a map and a list’s entries', () => {
    expect(secretFieldPaths(SCHEMA)).toEqual([['auth'], ['extra'], ['users', '*']])
  })

  it('leaves none of its values where they are shown or kept', () => {
    const paths = secretFieldPaths(SCHEMA)
    for (const shown of [omitSecretPaths(VALUES, paths), maskSecretPaths(VALUES, paths)]) {
      expect(JSON.stringify(shown)).not.toMatch(/4321|t0ken-value|extra-value|user-value/)
      expect(shown).toMatchObject({ name: 'orders' })
    }
    expect(secretValuesOf(VALUES, paths)).toEqual(expect.arrayContaining(['4321', 't0ken-value', 'extra-value', 'user-value']))
  })

  it('draws the text fields inside it as password fields', () => {
    const drawn = applyFieldConfig(SCHEMA, {}) as { properties: { auth: { properties: { token: JSONSchema4 } }; name: JSONSchema4 } }
    expect(isSecretSchemaNode(drawn.properties.auth.properties.token)).toBe(true)
    expect(isSecretSchemaNode(drawn.properties.name)).toBe(false)
    expect(secretFieldPaths(drawn as JSONSchema4)).toEqual([['auth'], ['extra'], ['users', '*']])
  })
})
