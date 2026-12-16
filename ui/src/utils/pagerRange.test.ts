import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from '../i18n'

import { pagerRange } from './pagerRange'

afterEach(async () => { await setLocale('en') })

describe('pagerRange', () => {
  it('reads from the catalog in English, with thousands grouped', async () => {
    await setLocale('en')
    expect(pagerRange(94, [1, 15])).toBe('1–15 of 94')
    expect(pagerRange(12345, [10001, 10020])).toBe('10,001–10,020 of 12,345')
  })

  it('reads in Italian, with Italian grouping', async () => {
    await setLocale('it')
    expect(pagerRange(94, [1, 15])).toBe('1–15 di 94')
    expect(pagerRange(12345, [10001, 10020])).toBe('10.001–10.020 di 12.345')
  })
})
