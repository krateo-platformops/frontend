import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'

import actions from './actions.schema.json'

const rest = (actions as { properties: { rest: { items: Record<string, unknown> } } }).properties.rest.items
const validate = new Ajv({ strict: false }).compile(rest)
// eslint-disable-next-line no-template-curly-in-string
const valid = { headers: [], id: 'a', onConflict: { reread: 'read', shown: { data: '{"a":"1"}' }, unchanged: '${ .shown == .current }' }, type: 'rest' }

describe('rest action option onConflict', () => {
  it('takes reread, shown and unchanged, all three required, and nothing else', () => {
    expect(validate(valid)).toBe(true)
    for (const left of ['reread', 'shown', 'unchanged']) {
      const { [left]: _omitted, ...rest } = valid.onConflict as Record<string, unknown>
      expect(validate({ ...valid, onConflict: rest }), `without ${left}`).toBe(false)
    }
    expect(validate({ ...valid, onConflict: { ...valid.onConflict, retry: 1 } })).toBe(false)
  })

  it('shown is a map of texts: a value that is not text is refused, so nothing in the CRD is free-form', () => {
    expect(validate({ ...valid, onConflict: { ...valid.onConflict, shown: { data: { a: '1' } } } })).toBe(false)
    expect(validate({ ...valid, onConflict: { ...valid.onConflict, shown: { count: 3 } } })).toBe(false)
    expect(validate({ ...valid, onConflict: { ...valid.onConflict, shown: { count: '3' } } })).toBe(true)
  })

  it('is optional: an action without it is still valid', () => {
    const { onConflict: _none, ...plain } = valid
    expect(validate(plain)).toBe(true)
  })

  it('declares no default for any of its fields', () => {
    const text = JSON.stringify((rest.properties as Record<string, unknown>).onConflict)
    expect(text).not.toContain('"default"')
  })
})
