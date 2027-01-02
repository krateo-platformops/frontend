import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import enCatalog from './en.json'
import itCatalog from './it.json'
import { resetMissingKeyWarnings } from './resolve'

import { i18n, setLocale, getLocale, resolveMessage } from '.'

const BUNDLE = 'translation'

describe('resolveMessage: the fallback order of issue #317', () => {
  let warn: MockInstance<typeof console.warn>

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'test.both': 'Both (en)', 'test.only-en': 'English only', 'test.plural': '{count, plural, one {# blueprint} other {# blueprints}}' })
    i18n.addResources('it', BUNDLE, { 'test.both': 'Entrambi (it)' })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    warn.mockRestore()
    await setLocale('en')
  })

  it('is fixed to EN until a switcher exists', () => {
    expect(getLocale()).toBe('en')
  })

  it('1. uses the current locale catalog first', async () => {
    await setLocale('it')
    expect(resolveMessage('test.both', { literal: 'literal' })).toBe('Entrambi (it)')
  })

  it('2. falls back to the EN catalog when the locale has no entry', async () => {
    await setLocale('it')
    expect(resolveMessage('test.only-en', { literal: 'literal' })).toBe('English only')
  })

  it('3. falls back to the CR literal when no catalog has the key, without a warning', () => {
    expect(resolveMessage('test.absent', { literal: 'Blueprints' })).toBe('Blueprints')
    expect(warn).not.toHaveBeenCalled()
  })

  it('4. shows the key itself, visibly, and warns naming the widget, when nothing else exists', () => {
    expect(resolveMessage('test.absent', { source: 'Card @ page-x' })).toBe('test.absent')
    expect(warn).toHaveBeenCalledOnce()
    expect(String(warn.mock.calls[0][0])).toContain('Card @ page-x')
    expect(String(warn.mock.calls[0][0])).toContain('test.absent')
  })

  it('warns once per widget and key, not on every render', () => {
    resolveMessage('test.absent', { source: 'Card @ a' })
    resolveMessage('test.absent', { source: 'Card @ a' })
    resolveMessage('test.absent', { source: 'Card @ b' })
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('an empty literal is still a literal: the key is not shown over a deliberately empty string', () => {
    expect(resolveMessage('test.absent', { literal: '' })).toBe('')
  })

  it('the catalog wins over the literal', () => {
    expect(resolveMessage('test.both', { literal: 'literal' })).toBe('Both (en)')
  })

  it('formats ICU params, so server-computed {key, params} text can plug in', () => {
    expect(resolveMessage('test.plural', { params: { count: 1 } })).toBe('1 blueprint')
    expect(resolveMessage('test.plural', { params: { count: 12 } })).toBe('12 blueprints')
  })

  it('refuses an unsupported locale instead of coercing it', async () => {
    await expect(setLocale('xx' as 'en')).rejects.toThrow(/unsupported locale/)
    expect(getLocale()).toBe('en')
  })
})

describe('resolveMessage: a sentence that needs arguments it was not given', () => {
  let warn: MockInstance<typeof console.warn>
  const SENTENCE = 'I agree that {operator} may process my data for {service}.'

  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { 'test.consent': SENTENCE, 'test.plain': 'No arguments here.' })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    i18n.removeResourceBundle('en', BUNDLE)
    warn.mockRestore()
  })

  it('fills the sentence when the params are complete', () => {
    expect(resolveMessage('test.consent', { literal: 'literal', params: { operator: 'Acme', service: 'billing' } })).toBe('I agree that Acme may process my data for billing.')
    expect(warn).not.toHaveBeenCalled()
  })

  it('shows the literal, not the template, when there are no params at all', () => {
    expect(resolveMessage('test.consent', { literal: 'I agree to the terms.' })).toBe('I agree to the terms.')
  })

  it('shows the literal when the params are incomplete, and names what is missing', () => {
    expect(resolveMessage('test.consent', { literal: 'I agree to the terms.', params: { operator: 'Acme' } })).toBe('I agree to the terms.')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('"test.consent"')
    expect(warn.mock.calls[0][0]).toContain('{service}')
    expect(warn.mock.calls[0][0]).not.toContain('{operator}')
  })

  it('with no literal either, keeps the long-standing output: the entry as written when there are no params, the key when there are some', () => {
    expect(resolveMessage('test.consent')).toBe(SENTENCE)
    expect(resolveMessage('test.consent', { params: { operator: 'Acme' } })).toBe('test.consent')
  })

  it('a sentence with no arguments is unaffected, with or without a literal and params', () => {
    expect(resolveMessage('test.plain', { literal: 'literal' })).toBe('No arguments here.')
    expect(resolveMessage('test.plain', { literal: 'literal', params: { unused: 1 } })).toBe('No arguments here.')
    expect(resolveMessage('test.plain')).toBe('No arguments here.')
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('resolveMessage: a month as an option label (an ICU date argument)', () => {
  // The catalog entry of app.shared.date.month-year: one message, the month as ONE integer (epoch milliseconds).
  const MONTH = '{month, date, ::yyyyMMMM}'
  // The 15th at 12:00 UTC: the same calendar month in every time zone from UTC-12 to UTC+14.
  const DEC_15 = Date.UTC(2026, 11, 15, 12, 0, 0)
  // The 1st at 00:00 UTC: the month before, for a viewer west of UTC. This is why the server never sends it.
  const DEC_1 = Date.UTC(2026, 11, 1, 0, 0, 0)
  let warn: MockInstance<typeof console.warn>

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'test.month': MONTH })
    i18n.addResources('it', BUNDLE, { 'test.month': MONTH })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    warn.mockRestore()
    await setLocale('en')
  })

  it('shows the month in the viewer\'s language, from the 15th at 12:00 UTC, in whatever time zone the test runs', async () => {
    expect(resolveMessage('test.month', { literal: 'December 2026', params: { month: DEC_15 } })).toBe('December 2026')
    await setLocale('it')
    expect(resolveMessage('test.month', { literal: 'December 2026', params: { month: DEC_15 } })).toBe('dicembre 2026')
  })

  it('CONTROL: the 1st at 00:00 UTC slips to the month before wherever the zone is west of UTC', () => {
    const behindUtc = new Date(DEC_1).getTimezoneOffset() > 0
    expect(resolveMessage('test.month', { literal: 'December 2026', params: { month: DEC_1 } })).toBe(behindUtc ? 'November 2026' : 'December 2026')
  })

  it('a text where the number belongs shows the literal, and warns once naming the key and the param', () => {
    expect(resolveMessage('test.month', { literal: 'December 2026', params: { month: '2026-12-15' }, source: 'Select @ x' })).toBe('December 2026')
    expect(resolveMessage('test.month', { literal: 'December 2026', params: { month: '2026-12-15' }, source: 'Select @ x' })).toBe('December 2026')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain('"test.month"')
    expect(String(warn.mock.calls[0][0])).toContain('{month}')
  })

  it('a text where the number belongs, with no literal, shows the key and does not throw', () => {
    expect(resolveMessage('test.month', { params: { month: 'December' } })).toBe('test.month')
  })
})

describe('resolveMessage: a decimal given as a number takes the language\u2019s decimal mark', () => {
  it('writes a plain decimal argument with the comma in Italian, and leaves whole numbers and texts alone', () => {
    i18n.addResource('it', 'translation', 'test.decimal', '{cpu} core · {id} · {version}')
    expect(resolveMessage('test.decimal', { locale: 'it', params: { cpu: 13.3, id: 2026, version: '1.8' } })).toBe('13,3 core · 2026 · 1.8')
  })
  it('leaves an argument the message formats itself to the message', () => {
    i18n.addResource('it', 'translation', 'test.typed', '{share, number} %')
    expect(resolveMessage('test.typed', { locale: 'it', params: { share: 99.5 } })).toBe('99,5 %')
  })
  it('writes the same decimal with a point in English', () => {
    i18n.addResource('en', 'translation', 'test.decimal', '{cpu} core')
    expect(resolveMessage('test.decimal', { locale: 'en', params: { cpu: 13.3 } })).toBe('13.3 core')
  })
  it.each(['it', 'en'] as const)('never changes a text that is not a number given as one (%s): a version, an address', (locale) => {
    i18n.addResource(locale, 'translation', 'test.text-params', '{version} · {address} · {url}')
    const params = { address: '10.0.0.1:8080', url: 'https://10.1.2.3/v1.36', version: '1.36' }
    expect(resolveMessage('test.text-params', { locale, params })).toBe('1.36 · 10.0.0.1:8080 · https://10.1.2.3/v1.36')
  })
  it('takes a parameter name with pattern characters as a name, not a pattern', () => {
    i18n.addResource('it', 'translation', 'test.odd-name', '{cpu} core')
    expect(resolveMessage('test.odd-name', { locale: 'it', params: { 'a(': 1.5, 'b[': 'x', cpu: 13.3 } })).toBe('13,3 core')
  })
  it.each([['it', '13,3 core · 2 GiB · 1 pod'], ['en', '13.3 cores · 2 GiB · 1 pod']] as const)('writes the resource totals handed over in tenths (%s)', (locale, want) => {
    const key = 'app.observability.resources.summary-2'
    i18n.addResource(locale, BUNDLE, key, (locale === 'it' ? itCatalog : enCatalog)[key])
    expect(resolveMessage(key, { locale, params: { cpuTenths: 133, memTenths: 20, pods: 1 } })).toBe(want)
  })
})

describe('resolveMessage: an argument written as a number', () => {
  const key = 'test.price'
  const literal = 'the chart\u2019s own sentence'
  const say = (locale: 'en' | 'it', params: Record<string, number | string | null>) => {
    i18n.addResource(locale, BUNDLE, key, '{price, number, upToSix} USD')
    return resolveMessage(key, { literal, locale, params })
  }

  it.each([
    [0.000123, '0.000123', '0,000123'], [0.05, '0.05', '0,05'], [12, '12', '12'], [1234, '1,234', '1.234'], [1234.5, '1,234.5', '1.234,5'],
    [1234567.891234, '1,234,567.891234', '1.234.567,891234'], [0, '0', '0'], ['0.05', '0.05', '0,05'], ['0.012346', '0.012346', '0,012346'], ['0.5', '0.5', '0,5'], ['1234.5', '1,234.5', '1.234,5'],
  ] as const)('writes %s with up to six decimals and none added', (price, en, it_) => {
    expect([say('en', { price }), say('it', { price })]).toEqual([`${en} USD`, `${it_} USD`])
  })

  it.each([null, '', ' ', 'abc', '<0.01', Number.NaN, Number.POSITIVE_INFINITY])('shows the literal, never NaN or 0, for %s', (price) => {
    expect([say('en', { price }), say('it', { price })]).toEqual([literal, literal])
  })

  it('looks only at the branch that is written: a number passed over may be anything', () => {
    i18n.addResource('en', BUNDLE, 'test.branch', '{kind, select, none {No samples} other {{ms, number, grouped} ms}}')
    const at = (params: Record<string, string | number | null>) => resolveMessage('test.branch', { literal, locale: 'en', params })
    expect([at({ kind: 'none', ms: null }), at({ kind: 'met', ms: 1200 }), at({ kind: 'met', ms: 'abc' })]).toEqual(['No samples', '1,200 ms', literal])
  })

  it('keeps the Italian sentence when the branch passed over holds an empty or null number', () => {
    i18n.addResource('it', BUNDLE, 'test.hidden', '{kind, select, a {{n, number} pezzi} other {Nessun dato}}')
    const at = (count: string | null) => resolveMessage('test.hidden', { literal, locale: 'it', params: { kind: 'other', n: count } })
    expect([at(''), at(null)]).toEqual(['Nessun dato', 'Nessun dato'])
  })

  it('leaves a plural argument as it was', () => {
    i18n.addResource('en', BUNDLE, 'test.count', '{count, plural, one {# pod} other {# pods}}')
    expect(resolveMessage('test.count', { literal, locale: 'en', params: { count: 2 } })).toBe('2 pods')
  })
})

describe('resolveMessage: a unit price in the costs pages', () => {
  const units = ['core-hours', 'gib-hours', 'mib-hours', 'instance-hours', 'floating-ip-hours', 'composition-hours', 'compositions']
  const keys = ['app.showback.usage.price-per', ...units.map((unit) => `app.showback.usage.price-per-${unit}`)] as (keyof typeof enCatalog)[]

  it.each(keys)('writes the price of %s in the language, and never NaN', (key) => {
    for (const [locale, catalog, want] of [['en', enCatalog, '0.000123 USD'], ['it', itCatalog, '0,000123 USD']] as const) {
      i18n.addResource(locale, BUNDLE, key, catalog[key])
      const say = (price: string) => resolveMessage(key, { literal: 'as the chart wrote it', locale, params: { currency: 'USD', price, unit: 'core-hour' } })
      expect(say('0.000123').startsWith(`${want} per `), say('0.000123')).toBe(true)
      expect(say('not available')).toBe('as the chart wrote it')
    }
  })
})
