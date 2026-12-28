import { IntlMessageFormat } from 'intl-messageformat'
import { afterEach, describe, expect, it, vi } from 'vitest'

import en from './en.json'
import it_ from './it.json'
import { RESERVED_PARAM_NAMES } from './reservedParams'
import { resetMissingKeyWarnings, resolveMessage } from './resolve'

/**
 * TWO WAYS A CATALOG MESSAGE FAILS QUIETLY, and what refuses them here.
 *
 * (B14) A message the ICU parser rejects (`{x, select, not-evaluated {…}}`: a hyphen is not a select option name) does
 * not throw on a screen: the resolver falls to the English or the literal, so one language silently reads as another.
 * Every en and it message is parsed with the parser the app uses (intl-messageformat via i18next-icu).
 *
 * (B12) A placeholder named like one of i18next's own options (`{ns}`, `{lng}`, …) is read as the option and the
 * message shows its raw key. No message may name one.
 */
type Node = { type: number; value?: string; options?: Record<string, { value: Node[] }>; children?: Node[] }

const parse = (message: string, locale: string): Node[] => new IntlMessageFormat(message, locale).getAst()

/** The names of every argument in a message, nested branches and tags included. */
const argumentNames = (nodes: Node[]): string[] => nodes.flatMap((node) => {
  // 0 literal, 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 7 pound, 8 tag.
  if (node.type === 0 || node.type === 7) { return [] }
  const own = node.type === 8 ? [] : [node.value ?? '']
  const branches = Object.values(node.options ?? {}).flatMap((option) => argumentNames(option.value))
  return [...own, ...branches, ...argumentNames(node.children ?? [])]
})

const catalogs: [string, Record<string, string>][] = [['en', en], ['it', it_]]

describe.each(catalogs)('the %s catalog', (locale, catalog) => {
  it('parses every message as ICU', () => {
    const broken = Object.entries(catalog).flatMap(([key, message]) => {
      try {
        parse(message, locale)
        return []
      } catch (error) {
        return [`${key}: ${(error as Error).message}`]
      }
    })
    expect(broken).toEqual([])
  })

  it('names no i18next option as a placeholder', () => {
    const clashing = Object.entries(catalog).flatMap(([key, message]) => {
      try {
        return argumentNames(parse(message, locale)).filter((name) => RESERVED_PARAM_NAMES.has(name)).map((name) => `${key}: {${name}}`)
      } catch {
        return []
      }
    })
    expect(clashing).toEqual([])
  })
})

/**
 * (B14b) The catalog writes an apostrophe as the typographic ’. A STRAIGHT one between letters (`dell'agente`) is the
 * same character ICU uses to quote, and next to a placeholder (`dell'{name}`) it quotes it: the argument vanishes from
 * the message and the viewer reads a literal `{name}`. Deliberate quoting (`'{'`, `'<'`) is not between two letters.
 */
const ELISION = /(?<=[\p{L}])'(?=[\p{L}])/u

describe('the Italian catalog apostrophes', () => {
  it('writes elisions with ’, never a straight apostrophe between letters', () => {
    const straight = Object.entries(it_ as Record<string, string>).filter(([, message]) => ELISION.test(message)).map(([key]) => key)
    expect(straight).toEqual([])
  })

  it('control: the rule matches an elision and leaves ICU quoting alone, and a straight apostrophe really swallows a placeholder', () => {
    expect(ELISION.test("dell'agente")).toBe(true)
    expect(ELISION.test('dell’agente')).toBe(false)
    expect(ELISION.test("a literal '{'brace'}' here")).toBe(false)
    expect(argumentNames(parse("Nome dell'{name}", 'it'))).toEqual([])
    expect(argumentNames(parse('Nome dell’{name}', 'it'))).toEqual(['name'])
  })
})

describe('the guards can fail (controls)', () => {
  it('the ICU check rejects a select option with a hyphen, and an unclosed brace', () => {
    expect(() => parse('{state, select, not-evaluated {Not evaluated} other {Other}}', 'en')).toThrow()
    expect(() => parse('{state, select, ready {Ready} other {Other}', 'en')).toThrow()
    expect(() => parse('{state, select, notEvaluated {Not evaluated} other {Other}}', 'en')).not.toThrow()
  })

  it('the reserved-name check finds a clashing placeholder, plain, nested or in a tag, and lets count through', () => {
    expect(argumentNames(parse('Namespace {ns}', 'en')).filter((name) => RESERVED_PARAM_NAMES.has(name))).toEqual(['ns'])
    expect(argumentNames(parse('{n, plural, one {# in {ns}} other {# in {ns}}}', 'en'))).toContain('ns')
    expect(argumentNames(parse('<b>{lng}</b>', 'en'))).toContain('lng')
    expect(argumentNames(parse('{count, plural, one {# kind} other {# kinds}}', 'en')).filter((name) => RESERVED_PARAM_NAMES.has(name))).toEqual([])
  })
})

describe('the resolver and a reserved param name', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    resetMissingKeyWarnings()
  })

  it('drops the param with ONE warning and shows the literal, never the raw key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const params = { ns: 'acme' }
    // A key with an entry that would need {ns} cannot be filled; the literal stands.
    expect(resolveMessage('app.test.reserved.missing', { literal: 'In acme', locale: 'en', params })).toBe('In acme')
    expect(resolveMessage('app.test.reserved.missing', { literal: 'In acme', locale: 'en', params })).toBe('In acme')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain('"ns"')
  })

  it('leaves ordinary params alone', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    resolveMessage('app.test.fine', { literal: 'x', locale: 'en', params: { count: 2, name: 'acme' } })
    expect(warn).not.toHaveBeenCalled()
  })
})

/**
 * (B14c) The same for English: `can’t`, `Krateo’s`, never `can't` between letters. A text that appears on screen in one
 * language and not the other with a different apostrophe reads as two products. The controller diagnostics
 * (`app.controller.diag.*`) follow the rule too: the tests that pin their English (diagnosticLeaf, diagnosticMapping,
 * controllerRound2, the leaf fixture) pin the typographic form.
 */
describe('the English catalog apostrophes', () => {
  it('writes apostrophes with ’, never a straight one between letters', () => {
    const straight = Object.entries(en as Record<string, string>)
      .filter(([, message]) => ELISION.test(message))
      .map(([key]) => key)
    expect(straight).toEqual([])
  })
})

/**
 * (B14d) An argument's format typed INSIDE a branch is text, not an argument: `{unit, select, calls {calls, number} other {…}}` shows the
 * words "calls, number" on screen (the branch holds the literal `calls, number`; it was in `app.observability.slo-line.30d` and `.range`).
 * No literal inside a select or plural branch may read `, number`, `, plural` or `, select` the way an argument's format does.
 */
const FORMAT_IN_TEXT = /, (?:number|plural|select|date|time)\s*(?:,|$)/

/** The literal pieces that sit inside a select or plural branch (any depth) and look like an argument's format. */
const formatTextInBranches = (nodes: Node[], inBranch = false): string[] => nodes.flatMap((node) => {
  if (node.type === 0) { return inBranch && FORMAT_IN_TEXT.test(node.value ?? '') ? [node.value ?? ''] : [] }
  const branches = Object.values(node.options ?? {}).flatMap((option) => formatTextInBranches(option.value, true))
  return [...branches, ...formatTextInBranches(node.children ?? [], inBranch)]
})

describe('no branch of the catalog shows an argument format as text', () => {
  it.each([['en', en], ['it', it_]] as const)('%s: no select or plural branch holds ", number" and the like', (locale, catalog) => {
    const bad = Object.entries(catalog as Record<string, string>)
      .filter(([, message]) => formatTextInBranches(parse(message, locale), false).length > 0)
      .map(([key]) => key)
    expect(bad).toEqual([])
  })

  it('control: the typo is found in a branch, and a real argument next to the branch is not', () => {
    expect(formatTextInBranches(parse('{unit, select, calls {calls, number} other {interactions}}', 'en'))).toEqual(['calls, number'])
    expect(formatTextInBranches(parse('{unit, select, calls {calls} other {interactions}} of {calls, number}', 'en'))).toEqual([])
  })
})

describe('the Italian product noun', () => {
  it('is "composition" in every text, never "composizione" or "composizioni"', () => {
    const old = Object.entries(it_ as Record<string, string>)
      .filter(([, message]) => /composizion/i.test(message))
      .map(([key]) => key)
    expect(old).toEqual([])
  })
})

describe('the SLO lines read the same whether an older chart hands over `calls` as a number or as a string', () => {
  const base = { burn: 'none', errors: 1, fetch: 'none', hot: 'no', range: '24h', unit: 'calls', verdict: 'below' }
  it.each(['app.observability.slo-line.30d', 'app.observability.slo-line.range'] as const)('%s', (key) => {
    for (const calls of [12, '12']) {
      const text = String(new IntlMessageFormat((en as Record<string, string>)[key], 'en').format({ ...base, calls }))
      expect(text).toContain('1 failed of 12 calls')
      expect(text).not.toContain(', number')
    }
    // the interaction unit keeps its own word
    expect(String(new IntlMessageFormat((en as Record<string, string>)[key], 'en').format({ ...base, calls: 12, unit: 'interactions' }))).toContain('1 failed of 12 interactions')
  })
})
