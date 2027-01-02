import { afterAll, describe, expect, it } from 'vitest'

import { resolveMessage, setLocale } from '.'

describe('the details line of a request in an unknown state', () => {
  afterAll(async () => { await setLocale('en') })

  it.each(['en', 'it'] as const)('says the cluster’s own words, the same in both languages (%s)', async (locale) => {
    await setLocale(locale)
    const say = (params: Record<string, string>) => resolveMessage('app.service-desk.request-unknown.details', { literal: 'as the chart wrote it', locale, params })
    expect(say({ hasMessage: 'yes', hasReason: 'yes', message: 'quota', reason: 'QuotaExceeded2028', status: 'False' })).toBe('Ready=False · QuotaExceeded2028. quota')
    expect(say({ hasMessage: 'no', hasReason: 'no', message: '', reason: '', status: '?' })).toBe('Ready=?')
    expect(say({ hasMessage: 'yes', hasReason: 'no', message: 'got {"code": {x}}', reason: '', status: 'False' })).toBe('Ready=False. got {"code": {x}}')
  })
})
