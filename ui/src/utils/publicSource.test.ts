import { describe, expect, it } from 'vitest'

import { applyPublicSource, hiddenBySource, readField } from './publicSource'

const source = { confirmationTtlSeconds: 86_400, nested: { resendEnabled: true }, resendIntervalSeconds: 90 }

describe('applyPublicSource', () => {
  it('fills a {source:field} param, with a unit when asked', () => {
    const data = { text: 'x', textKey: 'k', textParams: { fixed: 3, hours: '{source:confirmationTtlSeconds|hours}', seconds: '{source:resendIntervalSeconds}' } }
    expect(applyPublicSource(data, source)).toEqual({ text: 'x', textKey: 'k', textParams: { fixed: 3, hours: 24, seconds: 90 } })
  })

  it('a field the source lacks (or no source at all) drops the text, its key and its params: never guessed', () => {
    const data = { notice: 'Link', noticeKey: 'k', noticeParams: { hours: '{source:missing|hours}' }, title: 'Keep' }
    expect(applyPublicSource(data, source)).toEqual({ title: 'Keep' })
    expect(applyPublicSource(data, undefined)).toEqual({ title: 'Keep' })
  })

  it('works at any depth, and returns the same object when nothing names the source', () => {
    expect(applyPublicSource({ items: [{ label: 'a', labelParams: { n: '{source:resendIntervalSeconds|minutes}' } }] }, { resendIntervalSeconds: 120 })).toEqual({ items: [{ label: 'a', labelParams: { n: 2 } }] })
    const plain = { text: 'x', textParams: { n: 1 } }
    expect(applyPublicSource(plain, source)).toBe(plain)
  })

  it('a non-number under a unit is absent', () => {
    expect(applyPublicSource({ t: 'x', tParams: { n: '{source:nested|hours}' } }, source)).toEqual({})
  })
})

describe('a length of time is never rounded into a different one', () => {
  const lifetime = (seconds: unknown, unit: string) => applyPublicSource({ t: 'x', tKey: 'k', tParams: { n: `{source:ttl|${unit}}` } }, { ttl: seconds })

  it.each([
    [900, 'hours'], [5400, 'hours'], [1800, 'hours'], [0, 'hours'], [-3600, 'hours'], [90, 'minutes'], [3600, 'days'],
  ])('%s seconds under |%s is not a whole number of that unit (or is none): the text is left out', (seconds, unit) => {
    expect(lifetime(seconds, unit)).toEqual({})
  })

  it.each([[3600, 'hours', 1], [86_400, 'hours', 24], [86_400, 'days', 1], [900, 'minutes', 15]])('%s seconds under |%s is %s', (seconds, unit, count) => {
    expect(lifetime(seconds, unit)).toEqual({ t: 'x', tKey: 'k', tParams: { n: count } })
  })

  it('a missing or non-numeric lifetime leaves the text out, under any unit', () => {
    expect(lifetime(undefined, 'hours')).toEqual({})
    expect(lifetime('soon', 'duration')).toEqual({})
    expect(lifetime(undefined, 'duration')).toEqual({})
  })

  describe('|duration: the finished text, in the largest unit that holds it exactly, in the viewer\'s language', () => {
    const written = (seconds: unknown, locale?: string) => (applyPublicSource({ t: 'x', tKey: 'k', tParams: { d: '{source:ttl|duration}' } }, { ttl: seconds }, locale) as { tParams?: { d: string } }).tParams?.d

    it.each([
      [900, 'it', '15 minuti'], [5400, 'it', '90 minuti'], [3600, 'it', '1 ora'], [86_400, 'it', '24 ore'], [45, 'it', '45 secondi'],
      [900, 'en', '15 minutes'], [5400, 'en', '90 minutes'], [3600, 'en', '1 hour'], [86_400, 'en', '24 hours'],
    ])('%s seconds in %s is %s', (seconds, locale, text) => {
      expect(written(seconds, locale)).toBe(text)
    })

    it('says English when no language is given', () => { expect(written(900)).toBe('15 minutes') })

    it.each([[0], [-60], [1.5], [Number.NaN], [Number.POSITIVE_INFINITY], ['900'], [undefined], [null]])('%s is no lifetime: the sentence is left out', (seconds) => {
      expect(written(seconds, 'it')).toBeUndefined()
    })
  })
})

describe('publicSource.fill', () => {
  const data = (extra: object = {}) => ({ publicSource: { fill: [{ forPath: 'submitCooldown.seconds', source: 'resendIntervalSeconds' }], path: '/x' }, submitCooldown: { seconds: 5 }, title: 'x', ...extra })

  it('writes the source number at the named path', () => {
    expect(applyPublicSource(data(), source)).toMatchObject({ submitCooldown: { seconds: 90 }, title: 'x' })
  })

  it('leaves the path unset when the source lacks it, is not a number, or failed', () => {
    expect((applyPublicSource(data(), undefined) as { submitCooldown: object }).submitCooldown).toEqual({})
    expect((applyPublicSource(data(), { resendIntervalSeconds: 'soon' }) as { submitCooldown: object }).submitCooldown).toEqual({})
  })
})

describe('hiddenBySource', () => {
  it('shows only while the field equals the value; failed, loading or absent hides', () => {
    const when = { visibleWhenSource: { equals: true, field: 'nested.resendEnabled' } }
    expect(hiddenBySource(when, source)).toBe(false)
    expect(hiddenBySource(when, { nested: { resendEnabled: false } })).toBe(true)
    expect(hiddenBySource(when, {})).toBe(true)
    expect(hiddenBySource(when, undefined)).toBe(true)
  })

  it('a widget without visibleWhenSource is never hidden', () => {
    expect(hiddenBySource({ text: 'x' }, undefined)).toBe(false)
  })

  it('readField walks a dotted path', () => {
    expect(readField(source, 'nested.resendEnabled')).toBe(true)
    expect(readField(source, 'nested.nope.deeper')).toBeUndefined()
  })
})
