/**
 * What a chip is checked against: the item schema, with the sentence the same constraint gives a scalar
 * field (schemaRules.ts), after the value. A number typed that is not one stays as typed.
 */
import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { chipListRule, chipProblem, chipValue, isChipList } from './chipRules'
import { rulesFor } from './schemaRules'

describe('isChipList', () => {
  it('is a list of plain strings or numbers, and nothing else', () => {
    expect(isChipList({ items: { type: 'string' }, type: 'array' })).toBe(true)
    expect(isChipList({ items: { type: 'integer' }, type: 'array' })).toBe(true)
    expect(isChipList({ items: { type: 'number' }, type: 'array' })).toBe(true)
    expect(isChipList({ items: { enum: ['a', 'b'], type: 'string' }, type: 'array' })).toBe(false)
    expect(isChipList({ items: { type: 'object' }, type: 'array' })).toBe(false)
    expect(isChipList({ items: { type: 'boolean' }, type: 'array' })).toBe(false)
    expect(isChipList({ type: 'string' })).toBe(false)
  })
})

describe('chipValue', () => {
  it('is a number for a number item when the text is one, else the text as typed', () => {
    expect(chipValue({ type: 'integer' }, '443')).toBe(443)
    expect(chipValue({ type: 'number' }, '0.5')).toBe(0.5)
    expect(chipValue({ type: 'integer' }, 'abc')).toBe('abc')
    expect(chipValue({ type: 'integer' }, '  ')).toBe('  ')
    expect(chipValue({ type: 'string' }, '443')).toBe('443')
  })
})

describe('chipProblem: the value, then what the scalar field says', () => {
  const cidr: JSONSchema4 = { pattern: '^[0-9.]+/[0-9]+$', type: 'string' }

  it('says for a chip what the scalar field of the same schema says, after the value', async () => {
    expect(chipProblem('Pod CIDRs', cidr, '10.8.0.0/14')).toBeUndefined()
    expect(chipProblem('Pod CIDRs', cidr, '10.12.0.0')).toBe('10.12.0.0: Use the format this field expects.')
    // the sentence IS the scalar field's: the rule a text field of the schema carries, rejecting with it
    const [rule] = rulesFor('podCIDRs', { ...cidr, title: 'Pod CIDRs' }, false) as Array<{ validator: (r: unknown, v: unknown) => Promise<void> }>
    await expect(rule.validator({}, '10.12.0.0')).rejects.toThrow('Use the format this field expects.')
  })

  it('says the length constraints as a scalar field does', () => {
    expect(chipProblem('Names', { minLength: 3, type: 'string' }, 'ab')).toBe('ab: Names must be at least 3 characters')
    expect(chipProblem('Names', { maxLength: 3, type: 'string' }, 'abcd')).toBe('abcd: Names must be at most 3 characters')
  })

  it('says the number constraints as a scalar field does', () => {
    const port: JSONSchema4 = { maximum: 65535, minimum: 1, type: 'integer' }
    expect(chipProblem('Ports', port, 443)).toBeUndefined()
    expect(chipProblem('Ports', port, 0)).toBe('0: Ports must be at least 1')
    expect(chipProblem('Ports', port, 70000)).toBe('70000: Ports must be at most 65535')
    expect(chipProblem('Ports', port, 1.5)).toBe('1.5: Ports must be a whole number')
    expect(chipProblem('Ports', { exclusiveMinimum: true, minimum: 0, type: 'number' }, 0)).toBe('0: Ports must be greater than 0')
    expect(chipProblem('Ports', { exclusiveMaximum: 10, type: 'number' } as unknown as JSONSchema4, 10)).toBe('10: Ports must be less than 10')
  })

  it('says text that is not a number is not one', () => {
    expect(chipProblem('Ports', { type: 'integer' }, 'http')).toBe('http: Ports must be a whole number')
    expect(chipProblem('Ratios', { type: 'number' }, 'x')).toBe('x: Ratios must be a number')
  })
})

describe('chipListRule', () => {
  const validate = (value: unknown) => (chipListRule('Names', { pattern: '^a', type: 'string' }) as { validator: (rule: unknown, value: unknown) => Promise<void> }).validator({}, value)

  it('passes a list of good chips, and an empty or absent one', async () => {
    await expect(validate(['ab', 'ac'])).resolves.toBeUndefined()
    await expect(validate([])).resolves.toBeUndefined()
    await expect(validate(undefined)).resolves.toBeUndefined()
  })

  it('names the first bad chip, and how many more are bad', async () => {
    await expect(validate(['ab', 'xx'])).rejects.toThrow('xx: Use the format this field expects.')
    await expect(validate(['xx', 'yy', 'zz'])).rejects.toThrow('xx: Use the format this field expects. +2 more')
  })
})
