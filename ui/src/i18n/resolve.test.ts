import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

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

  // i18next has options of its own by these names; a message's values must not be read as them.
  it.each(['ns', 'lng', 'context', 'defaultValue', 'keySeparator', 'replace', 'fallbackLng'])('fills a value called {%s} like any other', (name) => {
    i18n.addResources('en', BUNDLE, { 'test.reserved': `In {${name}}` })
    expect(resolveMessage('test.reserved', { params: { [name]: 'team-a' } })).toBe('In team-a')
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
