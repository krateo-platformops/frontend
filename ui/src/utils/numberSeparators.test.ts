import { describe, expect, it } from 'vitest'

import { formatCount, formatNumber, formatWrittenNumber } from './numberSeparators'

describe('formatCount', () => {
  it('writes a whole number with the thousands mark of the language, four digits included', () => {
    expect([formatCount(11300, 'it'), formatCount(4167, 'it'), formatCount(123456789, 'it'), formatCount(999, 'it'), formatCount(0, 'it')]).toEqual(['11.300', '4.167', '123.456.789', '999', '0'])
    expect([formatCount(11300, 'en'), formatCount(4167, 'en'), formatCount(-4167, 'en')]).toEqual(['11,300', '4,167', '-4,167'])
  })

  it('leaves everything that is not a whole number as it came: text, a decimal, a version, a missing value', () => {
    expect([formatCount('11300', 'it'), formatCount(1.5, 'it'), formatCount('1.8.240', 'it'), formatCount(undefined, 'it'), formatCount(Number.NaN, 'it')]).toEqual(['11300', 1.5, '1.8.240', undefined, Number.NaN])
  })
})

describe('formatNumber: the one function every figure of a chart goes through', () => {
  it('writes a decimal with the decimal mark of the language, and a whole number as formatCount does', () => {
    expect([formatNumber(1.69, 'it'), formatNumber(0.5, 'it'), formatNumber(25.5, 'it'), formatNumber(4167, 'it'), formatNumber(0, 'it')]).toEqual(['1,69', '0,5', '25,5', '4.167', '0'])
    expect([formatNumber(1.69, 'en'), formatNumber(1234.5, 'en'), formatNumber(-0.25, 'en'), formatNumber(4167, 'en')]).toEqual(['1.69', '1,234.5', '-0.25', '4,167'])
  })

  it('groups the whole part of a decimal too, and never rounds a figure the data has to six places', () => {
    expect([formatNumber(12345.678, 'it'), formatNumber(1234567.891234, 'it'), formatNumber(-4167.5, 'it')]).toEqual(['12.345,678', '1.234.567,891234', '-4.167,5'])
  })

  it('does not show the float noise of an axis tick (0.1 + 0.2)', () => {
    expect(formatNumber(0.1 + 0.2, 'it')).toBe('0,3')
  })

  it('leaves what is not a finite number as it came: text, a missing value, NaN, Infinity', () => {
    expect([formatNumber('1.69', 'it'), formatNumber(undefined, 'it'), formatNumber(null, 'it'), formatNumber(Number.NaN, 'it'), formatNumber(Infinity, 'it')]).toEqual(['1.69', undefined, null, Number.NaN, Infinity])
  })
})

describe('formatWrittenNumber: a number a template wrote as text', () => {
  it('writes a real number in the language', () => {
    expect(formatWrittenNumber('640000', 'it')).toBe('640.000')
    expect(formatWrittenNumber('640000', 'en')).toBe('640,000')
    expect(formatWrittenNumber('1.5', 'it')).toBe('1,5')
    expect(formatWrittenNumber('-3', 'it')).toBe('-3')
  })

  it('CONTROL: leaves any other text as it came', () => {
    for (const text of ['', '3 of 4', '75%', '007', '1.5.2', '1e3', '+5', ' 5', 'abc', '12 ms']) { expect(formatWrittenNumber(text, 'it')).toBe(text) }
  })
})
