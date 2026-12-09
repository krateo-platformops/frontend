import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { buildChanges } from './changeModel'

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const schema: JSONSchema4 = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    instances: { type: 'integer', title: 'Instances' },
    storage: {
      type: 'object',
      title: 'Storage',
      properties: {
        size: { type: 'string', title: 'Size' },
        resources: { type: 'object', title: 'Resources', properties: { cpu: { type: 'string', title: 'CPU' } } },
      },
    },
    token: { type: 'string', title: 'Token', format: 'password' },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const initial = { __owner: 'a__b__c', instances: 3, name: 'orders-db', storage: { resources: { cpu: '500m' }, size: '20Gi' } }

describe('buildChanges', () => {
  it('lists what differs old to new, and counts what stays', () => {
    const model = buildChanges({ initial, schema, values: { ...initial, instances: 5, storage: { ...initial.storage, size: '50Gi' } } })
    expect(model.changed).toBe(2)
    expect(model.unchanged).toBe(2)
    expect(model.rows.filter((row) => row.changed).map(({ after, before, label }) => ({ after, before, label }))).toEqual([
      { after: '5', before: '3', label: 'Instances' },
      { after: '50Gi', before: '20Gi', label: 'Storage · Size' },
    ])
  })

  it('names a nested value by the titles down to it', () => {
    const model = buildChanges({ initial, schema, values: { ...initial, storage: { resources: { cpu: '1' }, size: '20Gi' } } })
    expect(model.rows.find((row) => row.changed)?.label).toBe('Storage · Resources · CPU')
  })

  it('CONTROL: values equal to what the form opened with change nothing', () => {
    const model = buildChanges({ initial, schema, values: { ...initial } })
    expect(model.changed).toBe(0)
    expect(model.rows.length).toBe(4)
  })

  it('treats an emptied field and a never-filled one the same', () => {
    expect(buildChanges({ initial: { name: '' }, schema, values: { name: undefined } }).rows).toEqual([])
    const cleared = buildChanges({ initial, schema, values: { ...initial, name: '' } })
    expect(cleared.rows.find((row) => row.label === 'Name')).toMatchObject({ after: undefined, before: 'orders-db', changed: true })
  })

  it('a value that had none has no before', () => {
    const model = buildChanges({ initial: {}, schema, values: { name: 'x' } })
    expect(model.rows).toMatchObject([{ after: 'x', before: undefined, changed: true }])
  })

  it('never shows a secret, only that it changed', () => {
    const model = buildChanges({ initial, schema, values: { ...initial, token: 'hunter2' } })
    const row = model.rows.find((each) => each.label === 'Token')
    expect(row?.changed).toBe(true)
    expect(JSON.stringify(model)).not.toContain('hunter2')
  })

  it('leaves out the fields the form does not show', () => {
    const model = buildChanges({ hide: ['instances'], initial, schema, values: { ...initial, instances: 9 } })
    expect(model.changed).toBe(0)
  })
})
