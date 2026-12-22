/**
 * `joinList` / `splitList` — a list of values in one query parameter, with a comma allowed inside a value.
 *
 * What matters: an address written before this existed still reads the same; a value with a comma or a
 * backslash comes back as ONE value; and for every list of non-empty strings, reading what was written
 * gives the list back (checked over every list of up to three values made of a small alphabet that holds
 * both special characters). The CONTROL is the old behaviour (join and split at commas): the same
 * property fails for it on a comma, so the property is sensitive.
 */
import { describe, expect, it } from 'vitest'

import { joinList, splitList } from './queryList'

describe('splitList reads what was written before', () => {
  it('splits a plain list at commas', () => { expect(splitList('alpha,beta,gamma')).toEqual(['alpha', 'beta', 'gamma']) })
  it('a single value is one value', () => { expect(splitList('alpha')).toEqual(['alpha']) })
  it('an empty address value is no value', () => { expect(splitList('')).toEqual([]) })
  it('empty pieces are dropped, as before', () => { expect(splitList(',a,,b,')).toEqual(['a', 'b']) })
  it('the all marker stays a bare star', () => { expect(splitList('*')).toEqual(['*']) })
})

describe('a comma or a backslash inside a value', () => {
  it('writes a comma as backslash-comma', () => { expect(joinList(['a,b', 'c'])).toBe('a\\,b,c') })
  it('writes a backslash as two', () => { expect(joinList(['a\\b'])).toBe('a\\\\b') })
  it('reads a comma inside a value as part of it', () => { expect(splitList('a\\,b,c')).toEqual(['a,b', 'c']) })
  it('reads both together', () => { expect(splitList(joinList(['a\\,b', ',', '\\']))).toEqual(['a\\,b', ',', '\\']) })
  it('a value that ends in a backslash does not swallow the separator', () => { expect(splitList(joinList(['a\\', 'b']))).toEqual(['a\\', 'b']) })
  it('a lone backslash at the very end is read as a backslash', () => { expect(splitList('a\\')).toEqual(['a\\']) })
  it('a value without either character is written as it always was', () => { expect(joinList(['alpha', 'beta'])).toBe('alpha,beta') })
  it('empty values are not written', () => { expect(joinList(['a', '', 'b'])).toBe('a,b') })
})

describe('values named by the first users of the format', () => {
  const endsInBackslash = 'C:\\'
  const holdsEscapedComma = 'a\\,b'
  it('a value that ends in a backslash comes back whole, alone and before another value', () => {
    expect(splitList(joinList([endsInBackslash]))).toEqual([endsInBackslash])
    expect(splitList(joinList([endsInBackslash, 'x']))).toEqual([endsInBackslash, 'x'])
    expect(joinList([endsInBackslash, 'x'])).toBe('C:\\\\,x')
  })
  it('a value that holds a backslash-comma literally comes back whole', () => {
    expect(splitList(joinList([holdsEscapedComma]))).toEqual([holdsEscapedComma])
    expect(joinList([holdsEscapedComma])).toBe('a\\\\\\,b')
  })
  it('both in one list, in either order', () => {
    expect(splitList(joinList([endsInBackslash, holdsEscapedComma]))).toEqual([endsInBackslash, holdsEscapedComma])
    expect(splitList(joinList([holdsEscapedComma, endsInBackslash]))).toEqual([holdsEscapedComma, endsInBackslash])
  })
  it('a percent-encoded value (no comma, no backslash) passes through unchanged, in both directions', () => {
    expect(joinList(['team%2Ca', 'b'])).toBe('team%2Ca,b')
    expect(splitList('team%2Ca,b')).toEqual(['team%2Ca', 'b'])
  })
})

const ALPHABET = ['a', ',', '\\', '*', ' ']
const strings = (maxLength: number): string[] => {
  let level = ['']
  const all: string[] = []
  for (let length = 1; length <= maxLength; length += 1) {
    level = level.flatMap((prefix) => ALPHABET.map((character) => prefix + character))
    all.push(...level)
  }
  return all
}
const lists = (values: string[]): string[][] => [[], ...values.map((first) => [first]), ...values.flatMap((first) => values.map((second) => [first, second]))]

describe('the round trip', () => {
  const every = lists(strings(3))
  it('reading what joinList wrote gives the list back, for every list of up to two values of up to three characters', () => {
    const wrong = every.filter((list) => JSON.stringify(splitList(joinList(list))) !== JSON.stringify(list))
    expect(wrong).toEqual([])
    expect(every.length).toBeGreaterThan(10000)
  })
  it('CONTROL: the old join/split fails the same property on a comma', () => {
    const old = (list: string[]) => (list.join(',') ? list.join(',').split(',') : [])
    const wrong = every.filter((list) => JSON.stringify(old(list)) !== JSON.stringify(list))
    expect(wrong.length).toBeGreaterThan(0)
  })
})
