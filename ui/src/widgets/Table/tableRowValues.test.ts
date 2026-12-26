/**
 * A Table row as the payload a row action fires with: its cells by valueKey, and for a cell that has `stringValueKey` also that key and its values,
 * under `<valueKey>Key` and `<valueKey>Params`, so an action can read the words of a cell the row already shows (a drawer's `titleKeyField`).
 * Nothing is added for a cell with no key, and a column of that name always wins.
 */
import { describe, expect, it } from 'vitest'

import { tableRowValues } from './tableRowValues'

type Row = Parameters<typeof tableRowValues>[0]
const row = (...cells: Record<string, unknown>[]): Row => cells as unknown as Row

describe('tableRowValues', () => {
  it('carries the key and the values of a keyed cell beside its literal', () => {
    const values = tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'Group deleted team', stringValueKey: 'app.audit.row', stringValueParams: { code: 'team' }, type: 'string', valueKey: 'action' }, { kind: 'jsonSchemaType', stringValue: 'team', type: 'string', valueKey: 'name' }))
    expect(values).toEqual({ action: 'Group deleted team', actionKey: 'app.audit.row', actionParams: { code: 'team' }, name: 'team' })
  })

  it('carries the values as the JSON text a chart wrote, as they are', () => {
    expect(tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'x', stringValueKey: 'k', stringValueParams: '{"code":"team"}', type: 'string', valueKey: 'a' }))).toMatchObject({ aKey: 'k', aParams: '{"code":"team"}' })
  })

  it('CONTROL: a row with no keyed cell is exactly what it was', () => {
    expect(tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'team', type: 'string', valueKey: 'name' }, { kind: 'jsonSchemaType', numberValue: 3, type: 'integer', valueKey: 'n' }))).toEqual({ n: 3, name: 'team' })
  })

  it('a key with no values adds the key only, and a blank key adds nothing', () => {
    expect(tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'x', stringValueKey: 'k', type: 'string', valueKey: 'a' }))).toEqual({ a: 'x', aKey: 'k' })
    expect(tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'x', stringValueKey: '  ', type: 'string', valueKey: 'a' }))).toEqual({ a: 'x' })
  })

  it('a column that is itself called <valueKey>Key keeps its own value', () => {
    const values = tableRowValues(row({ kind: 'jsonSchemaType', stringValue: 'x', stringValueKey: 'k', type: 'string', valueKey: 'a' }, { kind: 'jsonSchemaType', stringValue: 'own', type: 'string', valueKey: 'aKey' }))
    expect(values.aKey).toBe('own')
  })
})
