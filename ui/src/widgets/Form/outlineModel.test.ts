import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { buildOutline, requiredFields, sectionFieldCounts } from './outlineModel'
import { formSections, GENERAL_SECTION, LOCATION_SECTION } from './sections'

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section order */
const schema: JSONSchema4 = {
  type: 'object',
  required: ['name', 'namespace', 'storage'],
  properties: {
    name: { type: 'string' },
    namespace: { type: 'string' },
    instances: { type: 'integer', default: 3 },
    image: { type: 'string' },
    database: { type: 'object', required: ['dbName'], properties: { dbName: { type: 'string' }, owner: { type: 'string' } } },
    storage: { type: 'object', required: ['size'], properties: { size: { type: 'string' }, class: { type: 'string' } } },
    resources: { type: 'object', properties: { cpu: { type: 'string' }, memory: { type: 'string' } } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const outlineFor = (values: unknown, errors: Array<[string, number]> = [], hidden: string[][] = []) => {
  const sections = formSections(schema.properties as Record<string, JSONSchema4>, [], [])
  return buildOutline(
    sections,
    requiredFields({ hidden, hide: [], schema, values }),
    new Map(errors),
    sectionFieldCounts({ hidden, hide: [], schema }),
  )
}
const stateOf = (outline: ReturnType<typeof outlineFor>, id: string) => outline.items.find((item) => item.id === id)

describe('the sections', () => {
  it('lists Name and location first, then General, then each object in schema order', () => {
    expect(formSections(schema.properties as Record<string, JSONSchema4>, [], []).map((section) => section.id)).toEqual([LOCATION_SECTION, GENERAL_SECTION, 'database', 'storage', 'resources'])
  })

  it('never invents a section: no name or namespace, no Name and location; no loose field, no General', () => {
    const only = { database: { properties: { a: { type: 'string' } }, type: 'object' }, storage: { properties: { b: { type: 'string' } }, type: 'object' } } as Record<string, JSONSchema4>
    expect(formSections(only, [], []).map((section) => section.id)).toEqual(['database', 'storage'])
  })

  it('holds a hidden name out of Name and location, and says an object by its title or its humanised key', () => {
    const props = { enableSomething: { type: 'boolean' }, extra: { properties: { a: { type: 'string' } }, title: 'Extra things', type: 'object' }, name: { type: 'string' }, tuning_options: { properties: { a: { type: 'string' } }, type: 'object' } } as Record<string, JSONSchema4>
    expect(formSections(props, ['name'], []).map((section) => section.label)).toEqual(['General', 'Extra things', 'Tuning options'])
  })
})

describe('the outline states', () => {
  it('done: every required field of the section has a value, and it says nothing more', () => {
    const outline = outlineFor({ name: 'orders-db', namespace: 'team', storage: { size: '10Gi' } })
    expect(stateOf(outline, LOCATION_SECTION)).toMatchObject({ left: 0, state: 'done' })
    expect(stateOf(outline, 'storage')).toMatchObject({ left: 0, state: 'done' })
  })

  it('N required left: counts the empty required fields of the section', () => {
    const outline = outlineFor({ name: '', namespace: '', storage: {} })
    expect(stateOf(outline, LOCATION_SECTION)).toMatchObject({ left: 2, state: 'left' })
    expect(stateOf(outline, 'storage')).toMatchObject({ left: 1, state: 'left' })
    const one = outlineFor({ name: 'orders-db', namespace: '' })
    expect(stateOf(one, LOCATION_SECTION)).toMatchObject({ left: 1, state: 'left' })
  })

  it('N errors: a failing field wins over what is left, and counts them', () => {
    const outline = outlineFor({ name: '', namespace: 'team' }, [[LOCATION_SECTION, 2], ['storage', 1]])
    expect(stateOf(outline, LOCATION_SECTION)).toMatchObject({ errors: 2, state: 'errors' })
    expect(stateOf(outline, 'storage')).toMatchObject({ errors: 1, state: 'errors' })
  })

  it('a section with nothing required just counts its fields', () => {
    const outline = outlineFor({ resources: { cpu: '1' } })
    expect(stateOf(outline, 'resources')).toMatchObject({ fields: 2, state: 'plain' })
    expect(stateOf(outline, GENERAL_SECTION)).toMatchObject({ fields: 2, state: 'plain' })
  })

  it('a required field inside an object nothing was entered in is not owed, until the object holds something', () => {
    const optional: JSONSchema4 = { properties: { name: { type: 'string' }, network: { properties: { host: { type: 'string' }, port: { type: 'integer' } }, required: ['host'], type: 'object' } }, type: 'object' }
    expect(requiredFields({ hide: [], hidden: [], schema: optional, values: { network: {} } })).toEqual([])
    expect(requiredFields({ hide: [], hidden: [], schema: optional, values: { network: { port: 80 } } }).map((field) => [field.label, field.filled])).toEqual([['Host', false]])
  })

  it('a field a condition hides, or the caller hides, is not owed', () => {
    const outline = outlineFor({ name: 'x', namespace: '', storage: {} }, [], [['namespace'], ['storage', 'size']])
    expect(stateOf(outline, LOCATION_SECTION)?.state).toBe('done')
    expect(stateOf(outline, 'storage')?.state).toBe('plain')
    expect(requiredFields({ hide: ['name'], hidden: [], schema, values: {} }).map((field) => field.label)).not.toContain('Name')
  })

  it('a required list is one field, filled by a row; a required checkbox is filled by a tick', () => {
    const lists: JSONSchema4 = { properties: { agree: { type: 'boolean', __krateoCheckbox: {} } as JSONSchema4, hosts: { items: { type: 'string' }, type: 'array' } }, required: ['hosts', 'agree'], type: 'object' }
    const owed = (values: unknown) => requiredFields({ hide: [], hidden: [], schema: lists, values }).map((field) => [field.label, field.filled])
    expect(owed({ agree: false, hosts: [] })).toEqual([['Agree', false], ['Hosts', false]])
    expect(owed({ agree: true, hosts: ['a'] })).toEqual([['Agree', true], ['Hosts', true]])
  })

  it('progress is the required fields with a value over all of them', () => {
    expect(outlineFor({ name: 'orders-db', namespace: 'team', storage: {} }).progress).toEqual({ filled: 2, total: 3 })
    expect(outlineFor({}).progress).toEqual({ filled: 0, total: 3 })
  })
})
