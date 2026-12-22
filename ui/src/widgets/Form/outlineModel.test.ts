import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { buildOutline, isFramedSchema, requiredFields, sectionFieldCounts } from './outlineModel'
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
    expect(requiredFields({ hidden: [], hide: [], schema: optional, values: { network: {} } })).toEqual([])
    expect(requiredFields({ hidden: [], hide: [], schema: optional, values: { network: { port: 80 } } }).map((field) => [field.label, field.filled])).toEqual([['Host', false]])
  })

  it('a field a condition hides, or the caller hides, is not owed', () => {
    const outline = outlineFor({ name: 'x', namespace: '', storage: {} }, [], [['namespace'], ['storage', 'size']])
    expect(stateOf(outline, LOCATION_SECTION)?.state).toBe('done')
    expect(stateOf(outline, 'storage')?.state).toBe('plain')
    expect(requiredFields({ hidden: [], hide: ['name'], schema, values: {} }).map((field) => field.label)).not.toContain('Name')
  })

  it('a required list is one field, filled by a row; a required checkbox is filled by a tick', () => {
    const lists: JSONSchema4 = { properties: { agree: { __krateoCheckbox: {}, type: 'boolean' }, hosts: { items: { type: 'string' }, type: 'array' } }, required: ['hosts', 'agree'], type: 'object' }
    const owed = (values: unknown) => requiredFields({ hidden: [], hide: [], schema: lists, values }).map((field) => [field.label, field.filled])
    expect(owed({ agree: false, hosts: [] })).toEqual([['Agree', false], ['Hosts', false]])
    expect(owed({ agree: true, hosts: ['a'] })).toEqual([['Agree', true], ['Hosts', true]])
  })
})

describe('when a form is framed (sections.ts isFramed)', () => {
  const text = { type: 'string' } as const
  // `count` loose fields besides name and namespace: two sections (Name and location, General) for any count >= 1
  const withFields = (count: number): Record<string, JSONSchema4> => ({
    name: text,
    namespace: text,
    ...Object.fromEntries(Array.from({ length: count }, (_, index) => [`field${index}`, text])),
  })
  const group: JSONSchema4 = { properties: { a: text }, type: 'object' }

  it('two sections with 8 fields in all stay compact, with 9 they are framed', () => {
    expect(isFramedSchema(withFields(6), [], [])).toBe(false)
    expect(isFramedSchema(withFields(7), [], [])).toBe(true)
  })

  it('three sections are framed however small the form is', () => {
    expect(isFramedSchema({ database: group, name: text, namespace: text, replicas: text }, [], [])).toBe(true)
  })

  it('one section is never framed, and a form of four fields (the composition form) is compact', () => {
    expect(isFramedSchema({ owner: text, replicas: text }, [], [])).toBe(false)
    expect(isFramedSchema({ __composition_name__: text, __composition_namespace__: text, owner: text, replicas: text }, [], [])).toBe(false)
  })

  it('counts the fields the form hides by `propertiesToHide` out', () => {
    expect(isFramedSchema(withFields(7), ['field0', 'field1'], [])).toBe(false)
  })
})
