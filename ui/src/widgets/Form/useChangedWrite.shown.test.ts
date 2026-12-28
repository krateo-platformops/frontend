import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { isShownField } from './useChangedWrite'

const SCHEMA: JSONSchema4 = {
  properties: {
    apiToken: { format: 'password', type: 'string' },
    global: { type: 'object' },
    hosts: { items: { type: 'string' }, type: 'array' },
    labels: { additionalProperties: { type: 'string' }, type: 'object' },
    limits: { properties: { cpu: { type: 'string' } }, type: 'object' },
    title: { type: 'string' },
  },
  type: 'object',
}
const shown = (path: string[], over: { hide?: string[]; secrets?: string[][]; store?: Record<string, unknown>; schema?: JSONSchema4 | undefined } = {}) =>
  isShownField(path, 'schema' in over ? over.schema : SCHEMA, over.hide ?? [], over.store ?? {}, over.secrets ?? [])

describe('which fields the form shows, so that their absence is a removal', () => {
  it('a field of the schema, a field inside a group, and each key of a map are shown', () => {
    expect(shown(['title'])).toBe(true)
    expect(shown(['limits', 'cpu'])).toBe(true)
    expect(shown(['labels'])).toBe(true)
    expect(shown(['labels', 'env'])).toBe(true)
  })

  it('a field the schema does not have, one the page hides, and a secret are not', () => {
    expect(shown(['injected'])).toBe(false)
    expect(shown(['limits', 'memory'])).toBe(false)
    expect(shown(['global'], { hide: ['global'] })).toBe(false)
    expect(shown(['apiToken'])).toBe(false)
    expect(shown(['title'], { secrets: [['title']] })).toBe(false)
  })

  it('without a schema nothing is shown', () => {
    expect(shown(['title'], { schema: undefined })).toBe(false)
  })

  it('a field a rule hides for these values is not shown', () => {
    const schema: JSONSchema4 = { properties: { kind: { type: 'string' }, size: { __krateoVisibleWhen: { equals: 'big', field: 'kind' }, type: 'string' } }, type: 'object' }
    expect(shown(['size'], { schema, store: { kind: 'small' } })).toBe(false)
    expect(shown(['size'], { schema, store: { kind: 'big' } })).toBe(true)
  })
})
