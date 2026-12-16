import { describe, expect, it } from 'vitest'

import { i18n } from '../../i18n'

import { PREVIEW_PLACEHOLDER, durationWords, previewArguments, previewSentence } from './previewSentence'

const SENTENCE = 'Fires when {service} has more than {threshold, plural, one {# error} other {# errors}}, {window, select, minutes {checked every 5 minutes} hours {checked hourly} other {checked on a schedule}}'

describe('previewArguments', () => {
  it('flattens nested fields with an underscore and keeps only text, numbers and booleans', () => {
    expect(previewArguments({ empty: '  ', list: [1], on: true, spec: { n: 3, name: 'x' } })).toEqual({ on: 'true', spec_n: 3, spec_name: 'x' })
  })
})

describe('previewSentence', () => {
  const say = (values: Record<string, unknown>, extra: { catalogKey?: string; locale?: 'en' | 'it' } = {}) => previewSentence({ locale: 'en', sentence: SENTENCE, values, ...extra })

  it('fills the values, with plural and select', () => {
    expect(say({ service: 'checkout', threshold: 1, window: 'minutes' })).toBe('Fires when checkout has more than 1 error, checked every 5 minutes')
    expect(say({ service: 'checkout', threshold: 5, window: 'hours' })).toBe('Fires when checkout has more than 5 errors, checked hourly')
  })

  it('follows what is typed', () => {
    expect(say({ service: 'a', threshold: 2, window: 'x' })).toContain('has more than 2 errors')
    expect(say({ service: 'ab', threshold: 3, window: 'x' })).toContain('Fires when ab has more than 3 errors')
  })

  it('a value that is not there reads as the placeholder, never "undefined", for any kind of argument', () => {
    const text = say({})!
    expect(text).toBe(`Fires when ${PREVIEW_PLACEHOLDER} has more than ${PREVIEW_PLACEHOLDER}, ${PREVIEW_PLACEHOLDER}`)
    expect(text).not.toMatch(/undefined|NaN|null/)
    expect(say({ service: 'a', threshold: 'not a number', window: 'hours' })).toContain(`more than ${PREVIEW_PLACEHOLDER}`)
  })

  it('takes the catalog entry in the viewer\'s language, else English\'s, else the CR\'s sentence', () => {
    i18n.addResourceBundle('en', 'translation', { 'test.preview.msg': 'Hello {who}' }, true, true)
    i18n.addResourceBundle('it', 'translation', { 'test.preview.msg': 'Ciao {who}' }, true, true)
    expect(say({ who: 'Ada' }, { catalogKey: 'test.preview.msg', locale: 'en' })).toBe('Hello Ada')
    expect(say({ who: 'Ada' }, { catalogKey: 'test.preview.msg', locale: 'it' })).toBe('Ciao Ada')
    expect(say({ service: 's', threshold: 1, window: 'minutes' }, { catalogKey: 'test.preview.absent' })).toContain('Fires when s')
  })

  it('is plain text: markup in the message or in a value is never turned into HTML', () => {
    expect(previewSentence({ locale: 'en', sentence: 'Go <b>{x}</b>', values: { x: 'a' } })).toBeUndefined()
    expect(previewSentence({ locale: 'en', sentence: 'Name {x}', values: { x: '<img src=x onerror=alert(1)>' } })).toBe('Name <img src=x onerror=alert(1)>')
  })

  it('CONTROL: a message that does not parse, or none at all, gives no sentence', () => {
    expect(previewSentence({ locale: 'en', sentence: 'Broken {x, plural,', values: {} })).toBeUndefined()
    expect(previewSentence({ locale: 'en', values: {} })).toBeUndefined()
  })
})

describe('durations in words', () => {
  it('turns Go and Prometheus durations into words, in English and Italian', () => {
    expect(durationWords('5m', 'en')).toBe('5 minutes')
    expect(durationWords('1m', 'en')).toBe('1 minute')
    expect(durationWords('1h30m', 'en')).toBe('1 hour 30 minutes')
    expect(durationWords('2d', 'en')).toBe('2 days')
    expect(durationWords('500ms', 'en')).toBe('500 milliseconds')
    expect(durationWords('5m', 'it')).toBe('5 minuti')
    expect(durationWords('1h', 'it')).toBe('1 ora')
  })

  it('CONTROL: text that is not a duration has no words', () => {
    for (const text of ['', '5', 'five minutes', '5 m', '5x', 'm5']) { expect(durationWords(text, 'en')).toBeUndefined() }
  })

  it('a sentence says `{x_duration}` in words, and the placeholder when x is not a duration', () => {
    const sentence = 'Checked every {every_duration}'
    expect(previewSentence({ locale: 'en', sentence, values: { every: '5m' } })).toBe('Checked every 5 minutes')
    expect(previewSentence({ locale: 'it', sentence, values: { every: '5m' } })).toBe('Checked every 5 minuti')
    expect(previewSentence({ locale: 'en', sentence, values: { every: 'soon' } })).toBe(`Checked every ${PREVIEW_PLACEHOLDER}`)
    expect(previewArguments({ every: '5m' }, 'en')).toEqual({ every: '5m', every_duration: '5 minutes' })
  })
})

describe('previewSentence — whenComplete', () => {
  const wait = (values: Record<string, unknown>) => previewSentence({ locale: 'en', sentence: SENTENCE, values, whenComplete: true })

  it('says nothing until every field it uses has a value', () => {
    expect(wait({})).toBeUndefined()
    expect(wait({ service: 'checkout', threshold: 1 })).toBeUndefined()
    expect(wait({ service: 'checkout', threshold: 'not a number', window: 'hours' })).toBeUndefined()
  })

  it('says the whole sentence once none is missing, the same as without it', () => {
    expect(wait({ service: 'checkout', threshold: 5, window: 'hours' })).toBe('Fires when checkout has more than 5 errors, checked hourly')
  })

  it('a field only in a branch the message does not choose does not hold it back', () => {
    const sentence = '{mode, select, fixed {Every {minutes} minutes} other {On demand}}'
    expect(previewSentence({ locale: 'en', sentence, values: { mode: 'manual' }, whenComplete: true })).toBe('On demand')
    expect(previewSentence({ locale: 'en', sentence, values: { mode: 'fixed' }, whenComplete: true })).toBeUndefined()
    expect(previewSentence({ locale: 'en', sentence, values: { minutes: 5, mode: 'fixed' }, whenComplete: true })).toBe('Every 5 minutes')
  })

  it('without it (the default) the sentence shows from the start, as before', () => {
    expect(previewSentence({ locale: 'en', sentence: SENTENCE, values: {} })).toBe(`Fires when ${PREVIEW_PLACEHOLDER} has more than ${PREVIEW_PLACEHOLDER}, ${PREVIEW_PLACEHOLDER}`)
  })
})
