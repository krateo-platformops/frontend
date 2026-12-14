/* eslint-disable sort-keys/sort-keys-fix -- unsorted keys are what canonicalJson is tested on */
import { describe, expect, it } from 'vitest'

import { canonicalJson, draftCheckId } from './checkId'

describe('canonicalJson', () => {
  it('sorts every object\'s keys, at every depth, and keeps array order', () => {
    expect(canonicalJson([{ b: 1, a: [{ d: 'é', c: 1.5 }] }, 2])).toBe('[{"a":[{"c":1.5,"d":"é"}],"b":1},2]')
  })
})

describe('draftCheckId', () => {
  // Pinned: builder-gate's tests hold the same values for the same drafts (test/checkId.test.ts).
  it('is stable across key order and pinned', () => {
    expect(draftCheckId([{ b: 1, a: [{ d: 'é', c: 1.5 }] }])).toBe('26237394e9d01802')
    expect(draftCheckId([{ a: [{ c: 1.5, d: 'é' }], b: 1 }])).toBe('26237394e9d01802')
  })

  it('changes with any value, and with the order of the objects', () => {
    const one = { kind: 'Flex', metadata: { name: 'page-a' } }
    const two = { kind: 'Table', metadata: { name: 'a-table' } }
    expect(draftCheckId([one, two])).not.toBe(draftCheckId([two, one]))
    expect(draftCheckId([one])).not.toBe(draftCheckId([{ ...one, metadata: { name: 'page-b' } }]))
    expect(draftCheckId([one])).toMatch(/^[0-9a-f]{16}$/)
  })
})
