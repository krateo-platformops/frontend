/**
 * `compilePattern` — a JSON Schema `pattern` is read with the Unicode flag (ECMA 262), and a pattern that is not valid
 * in Unicode mode still compiles the way it always did.
 *
 * The bug: `new RegExp('^\p{L}+$')` without `u` reads `\p{L}` as the literal text `p{L}`, so a pattern that names
 * letters by property rejected every real name ("José", "Åsa", "Zoë"). The control is the old compile, which rejects them.
 */
import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import { PATTERN_MESSAGE_KEY } from './fieldKeys'
import { compilePattern, scalarChecks } from './schemaRules'

const oldCompile = (pattern: string): RegExp => new RegExp(pattern)

const NAME = '^\\p{L}[\\p{L}\\p{M} \'’.-]*$'

describe('a pattern that names letters by property', () => {
  const name = compilePattern(NAME)!
  it('accepts names with accents and non-Latin letters', () => {
    for (const value of ['José', 'Zoë', 'Åsa', 'Łukasz', 'Мария', '李雷', 'Anne-Marie', 'D’Angelo', 'O\'Neil']) {
      expect(name.test(value), value).toBe(true)
    }
  })
  it('still rejects what is not a name', () => {
    for (const value of ['-x', '1abc', ' x', '', '9', '@x']) {
      expect(name.test(value), value).toBe(false)
    }
  })
  it('CONTROL: the old compile rejects every real name, so the accept test above is sensitive', () => {
    const old = oldCompile(NAME)
    expect(['José', 'Zoë', 'Åsa', 'Мария'].filter((value) => old.test(value))).toEqual([])
  })
})

describe('a pattern that is not valid in Unicode mode', () => {
  it('compiles as it always did (an identity escape outside a class)', () => {
    // built from a variable on purpose: this is the pattern that is invalid with the u flag
    const source = '^a\\-b$'
    expect(() => new RegExp(source, 'u')).toThrow()
    const rx = compilePattern(source)!
    expect(rx.test('a-b')).toBe(true)
    expect(rx.test('ab')).toBe(false)
  })
  it('a pattern neither mode can compile is skipped', () => {
    expect(compilePattern('^(')).toBeUndefined()
  })
  it('a value that is not a string is no pattern', () => {
    expect(compilePattern(undefined)).toBeUndefined()
    expect(compilePattern(3)).toBeUndefined()
  })
})

/**
 * The patterns the portal's charts carry today (collected from their templates). For each: it is valid in Unicode mode,
 * so the change compiles it with `u`, and it answers the same as the old compile for a spread of values. A pattern of a
 * chart that stopped being valid with `u` would silently change here.
 */
const CHART_PATTERNS = [
  '^(https?://[^\\s]+)?$',
  '^[-._a-zA-Z0-9]{1,253}$',
  '^[a-z0-9]([-.a-z0-9]{0,251}[a-z0-9])?$',
  '^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$',
  '^[a-z0-9]([-a-z0-9]*[a-z0-9])?$',
  '^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$',
  '^[A-Za-z0-9._-]{0,128}$',
  '^[A-Za-z0-9._@:+=/-]{1,256}$',
  '^https?://[^\\s]+$',
  '^https?://[^\\s?#@\\\\]+$',
  '^(?!hub$)[a-z0-9]([-a-z0-9]*[a-z0-9])?$',
  '^[^/].*[^/]$',
  '^[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*$',
]
const SAMPLES = ['', 'a', 'ab', 'a-b', '-a', 'a-', 'A', 'Abc', 'a.b', 'a_b', 'a/b', 'org/repo', 'org/', '/x', 'x/', 'hub', 'hubs', 'http://x.y', 'https://x.y/z?q=1', 'https://x y',
  'https://a@b', 'ftp://x', 'José', 'a b', 'a--b', 'x'.repeat(64), 'x'.repeat(254), 'a:b', 'a@b', 'a+b=c']

describe('the patterns the charts carry', () => {
  it.each(CHART_PATTERNS)('%s is valid in Unicode mode and answers as before', (pattern) => {
    expect(() => new RegExp(pattern, 'u')).not.toThrow()
    const now = compilePattern(pattern)!
    const before = oldCompile(pattern)
    expect(SAMPLES.filter((value) => now.test(value) !== before.test(value))).toEqual([])
  })
})

describe('a pattern the schema author states in words', () => {
  const SENTENCE = "Letters, digits, spaces and . , & ' ( ) / - ; it starts with a letter or digit."
  const schema = (): JSONSchema4 => ({ properties: { name: { pattern: '^[\\p{L}\\p{N}]', type: 'string' } }, type: 'object' })

  it('validationMessages.patternMessage is written on the field, and only on the field it names', () => {
    const out = applyFieldConfig(schema(), { validationMessages: [{ name: 'name', patternMessage: SENTENCE }] })!
    const node = (out.properties as Record<string, Record<string, unknown>>).name
    expect(node[PATTERN_MESSAGE_KEY]).toBe(SENTENCE)
  })
  it('the failing check says the sentence, not the expression', () => {
    const out = applyFieldConfig(schema(), { validationMessages: [{ name: 'name', patternMessage: SENTENCE }] })!
    const node = (out.properties as Record<string, never>).name
    const failed = scalarChecks('Name', node).find((each) => !each.ok('-x'))
    expect(failed?.message).toBe(SENTENCE)
    expect(scalarChecks('Name', node).every((each) => each.ok('Ünï'))).toBe(true)
  })
  it('CONTROL: without a sentence the message is the generic one, which never shows the expression', () => {
    const out = applyFieldConfig(schema(), { validationMessages: [{ name: 'name', requiredMessage: 'Enter a name.' }] })!
    const node = (out.properties as Record<string, never>).name
    const failed = scalarChecks('Name', node).find((each) => !each.ok('-x'))
    expect(failed?.message).toBe('Check the format of this value.')
    expect(failed?.message).not.toContain('p{L}')
    expect(failed?.message).not.toBe(SENTENCE)
  })
  it('an empty sentence is no sentence', () => {
    const out = applyFieldConfig(schema(), { validationMessages: [{ name: 'name', patternMessage: '' }] })!
    expect((out.properties as Record<string, Record<string, unknown>>).name[PATTERN_MESSAGE_KEY]).toBeUndefined()
  })
})
