import { describe, expect, it } from 'vitest'

import { formatCount } from './numberSeparators'

describe('formatCount', () => {
  it('writes a whole number with the thousands mark of the language, four digits included', () => {
    expect([formatCount(11300, 'it'), formatCount(4167, 'it'), formatCount(123456789, 'it'), formatCount(999, 'it'), formatCount(0, 'it')]).toEqual(['11.300', '4.167', '123.456.789', '999', '0'])
    expect([formatCount(11300, 'en'), formatCount(4167, 'en'), formatCount(-4167, 'en')]).toEqual(['11,300', '4,167', '-4,167'])
  })

  it('leaves everything that is not a whole number as it came: text, a decimal, a version, a missing value', () => {
    expect([formatCount('11300', 'it'), formatCount(1.5, 'it'), formatCount('1.8.240', 'it'), formatCount(undefined, 'it'), formatCount(Number.NaN, 'it')]).toEqual(['11300', 1.5, '1.8.240', undefined, Number.NaN])
  })
})
