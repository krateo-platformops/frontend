import { describe, expect, it } from 'vitest'

import { isShortText, paragraphsOf, resolvePick, SHORT_TEXT_LIMIT } from './sourcePick'

const spec = { block: 'doc', fallbackLanguage: 'defaultLanguage', from: 'first.texts', name: 'first' }
const source = (overrides: Record<string, unknown> = {}) => ({
  doc: {
    defaultLanguage: 'en',
    first: { texts: [{ language: 'en', text: 'Hello', version: 'v1/en' }, { language: 'it-IT', text: 'Ciao', version: 'v1/it-IT' }] },
    ...overrides,
  },
})

describe('resolvePick', () => {
  it('picks the entry of the viewer language, matching a region tag by its primary language', () => {
    expect(resolvePick(spec, source(), 'it')).toEqual({ entry: { language: 'it-IT', text: 'Ciao', version: 'v1/it-IT' }, language: 'it-IT', state: 'picked', usedFallback: false })
    expect(resolvePick(spec, source(), 'en')).toMatchObject({ language: 'en', state: 'picked', usedFallback: false })
  })

  it('falls back to the block default and says so when the viewer language has no entry', () => {
    expect(resolvePick(spec, source(), 'de')).toMatchObject({ entry: { text: 'Hello' }, language: 'en', state: 'picked', usedFallback: true })
  })

  it('never takes "the first entry": no entry for the viewer and no usable default is unresolved', () => {
    expect(resolvePick(spec, source({ defaultLanguage: 'fr' }), 'de')).toEqual({ state: 'unresolved' })
    expect(resolvePick({ ...spec, fallbackLanguage: undefined }, source(), 'de')).toEqual({ state: 'unresolved' })
  })

  it('is inactive while the source has no block, whatever else it holds, and while there is no source at all', () => {
    expect(resolvePick(spec, { other: 1 }, 'it')).toEqual({ state: 'inactive' })
    expect(resolvePick(spec, { doc: 'text' }, 'it')).toEqual({ state: 'inactive' })
    expect(resolvePick(spec, undefined, 'it')).toEqual({ state: 'inactive' })
  })

  it('is absent when the block is there but the list is not (this thing is not offered)', () => {
    expect(resolvePick({ ...spec, from: 'second.texts' }, source(), 'it')).toEqual({ state: 'absent' })
  })

  it('keeps only the scalar fields of the entry', () => {
    const picked = resolvePick(spec, source({ first: { texts: [{ language: 'en', nested: { a: 1 }, number: 3, text: 'Hi' }] } }), 'en')
    expect(picked).toMatchObject({ entry: { language: 'en', number: 3, text: 'Hi' }, state: 'picked' })
    expect(picked.state === 'picked' && 'nested' in picked.entry).toBe(false)
  })

  it('reads the language from the field the spec names', () => {
    const own = { ...spec, languageField: 'lang' }
    expect(resolvePick(own, source({ first: { texts: [{ lang: 'it', text: 'Ciao' }] } }), 'it')).toMatchObject({ entry: { text: 'Ciao' }, state: 'picked' })
  })
})

describe('isShortText', () => {
  it('is short up to the limit and long one character above it', () => {
    expect(isShortText('a'.repeat(SHORT_TEXT_LIMIT))).toBe(true)
    expect(isShortText('a'.repeat(SHORT_TEXT_LIMIT + 1))).toBe(false)
  })

  it('is long with any line break', () => {
    expect(isShortText('one\ntwo')).toBe(false)
    expect(isShortText('one\r\ntwo')).toBe(false)
  })
})

describe('paragraphsOf', () => {
  it('starts a paragraph at an empty line and keeps a single line break inside one', () => {
    expect(paragraphsOf('a\nb\n\nc')).toEqual(['a\nb', 'c'])
    expect(paragraphsOf('a\r\n\r\nb')).toEqual(['a', 'b'])
  })

  it('changes nothing else', () => {
    expect(paragraphsOf('  <b>x</b> & y  ')).toEqual(['  <b>x</b> & y  '])
  })
})
