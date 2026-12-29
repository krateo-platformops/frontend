import { describe, expect, it } from 'vitest'

import { listGroups } from './listGroups'

const items = [
  { name: 'a', state: 'Ready' },
  { name: 'b', state: 'Failed' },
  { name: 'c', state: 'Ready' },
  { name: 'd' },
  { name: 'e', state: 'Pending' },
  { name: 'f', state: '' },
  { name: 'g', state: null },
]

const names = (group: { items: unknown[] }) => group.items.map((item) => (item as { name: string }).name)

describe('listGroups: the groups of a List `groupBy`', () => {
  it('makes one group per value, in the order the values first appear, and keeps the items in the data\'s order', () => {
    const groups = listGroups(items, { field: 'state' })
    expect(groups.map((group) => group.value)).toEqual(['Ready', 'Failed', 'Pending', undefined])
    expect(names(groups[0])).toEqual(['a', 'c'])
  })

  it('puts an item with no value (absent, empty, null) in a last group, with no value and no label', () => {
    const last = listGroups(items, { field: 'state' }).at(-1)
    expect(last).toMatchObject({ label: undefined, value: undefined })
    expect(names(last ?? { items: [] })).toEqual(['d', 'f', 'g'])
  })

  it('makes no group of items with no value when every item has one', () => {
    expect(listGroups([{ state: 'Ready' }], { field: 'state' }).map((group) => group.value)).toEqual(['Ready'])
  })

  it('takes the values `order` lists first, in its order, skips a listed value with no item, then the rest as they appear', () => {
    const groups = listGroups(items, { field: 'state', order: ['Pending', 'Unknown', 'Failed', 'Pending'] })
    expect(groups.map((group) => group.value)).toEqual(['Pending', 'Failed', 'Ready', undefined])
  })

  it('names a group by its first item\'s `labelField`, else by the value', () => {
    const groups = listGroups(
      [{ state: 'Failed', stateLabel: 'Needs attention' }, { state: 'Failed', stateLabel: 'ignored' }, { state: 'Ready', stateLabel: '' }],
      { field: 'state', labelField: 'stateLabel' },
    )
    expect(groups.map((group) => group.label)).toEqual(['Needs attention', 'Ready'])
  })

  it('groups a number or a boolean by its text, and an object or a non-object item as having no value', () => {
    const groups = listGroups([{ n: 3 }, { n: true }, { n: { a: 1 } }, 'plain'], { field: 'n' })
    expect(groups.map((group) => group.value)).toEqual(['3', 'true', undefined])
    expect(groups.at(-1)?.items).toHaveLength(2)
  })

  it('has no group for no item', () => {
    expect(listGroups([], { field: 'state' })).toEqual([])
  })
})
