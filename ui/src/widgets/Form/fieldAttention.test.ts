import { describe, expect, it } from 'vitest'

import { errorsBySection } from './failedFields'
import { attentionFields, firstLabels, nextField } from './fieldAttention'
import { createFieldLabelRegistry } from './fieldLabels'

const SCHEMA = {
  properties: {
    name: { title: 'Name', type: 'string' },
    storage: { properties: { size: { title: 'Storage size', type: 'string' } }, title: 'Storage', type: 'object' },
  },
  type: 'object',
} as const

describe('errorsBySection', () => {
  it('counts a failing field under its group, and a loose one under the general section', () => {
    const counts = errorsBySection([['name'], ['storage', 'size'], ['storage', 'class'], ['network', 'host']], ['storage', 'network'])
    expect([...counts]).toEqual([['__general__', 1], ['storage', 2], ['network', 1]])
  })
  it('is empty when nothing is failing', () => {
    expect(errorsBySection([], ['storage']).size).toBe(0)
  })
})

describe('attentionFields', () => {
  it('names a field of a form without a schema by the label its input widget drew, not by its name (#1542)', () => {
    const labels = createFieldLabelRegistry()
    labels.register(['contactEmail'], 'Who should we write to?')
    expect(attentionFields([['contactEmail'], ['other']], undefined, labels)).toEqual([
      { label: 'Who should we write to?', path: ['contactEmail'] },
      { label: 'other', path: ['other'] },
    ])
  })
  it('names each failing field as the form shows it', () => {
    expect(attentionFields([['name'], ['storage', 'size']], SCHEMA)).toEqual([
      { label: 'Name', path: ['name'] },
      { label: 'Storage size', path: ['storage', 'size'] },
    ])
  })
  it('names a path the schema does not resolve by its last word', () => {
    expect(attentionFields([['storage', 'unknown']], SCHEMA)[0].label).toBe('unknown')
  })
})

describe('nextField: Go to next cycles the failing fields in order', () => {
  const keys = ['a', 'b', 'c']
  it('starts at the first when nothing was visited', () => { expect(nextField(keys, null)).toBe(0) })
  it('goes to the one after the one visited', () => { expect(nextField(keys, { index: 0, key: 'a' })).toBe(1) })
  it('wraps round from the last to the first', () => { expect(nextField(keys, { index: 2, key: 'c' })).toBe(0) })
  it('goes to the one now standing where the visited one was, once it is fixed', () => {
    expect(nextField(['a', 'c'], { index: 1, key: 'b' })).toBe(1)
    expect(nextField(['a'], { index: 2, key: 'c' })).toBe(0)
  })
  it('is null when nothing is failing', () => { expect(nextField([], { index: 0, key: 'a' })).toBeNull() })
})

describe('firstLabels', () => {
  const field = (label: string) => ({ label, path: [label] })
  it('lists the first three and counts the rest', () => {
    expect(firstLabels([field('A'), field('B')])).toBe('A, B')
    expect(firstLabels([field('A'), field('B'), field('C'), field('D'), field('E')])).toBe('A, B, C +2')
  })
})
