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
    expect(applyPublicSource({ items: [{ label: 'a', labelParams: { n: '{source:resendIntervalSeconds|minutes}' } }] }, source)).toEqual({ items: [{ label: 'a', labelParams: { n: 2 } }] })
    const plain = { text: 'x', textParams: { n: 1 } }
    expect(applyPublicSource(plain, source)).toBe(plain)
  })

  it('a non-number under a unit is absent', () => {
    expect(applyPublicSource({ t: 'x', tParams: { n: '{source:nested|hours}' } }, source)).toEqual({})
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
