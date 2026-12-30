/**
 * #1532: a Filters widget with a Select in `mode: multiple` (or a group of Checkboxes) hands the filter a LIST. It was read
 * as text, `toLowerCase` threw, and the Table it filters was replaced by "Error while rendering widget" until a reload.
 */
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import { matchesFilter } from './filterMatch'

const team = (fieldValue: unknown) => ({ fieldName: ['team'], fieldValue })

describe('matchesFilter — a filter that holds several values (#1532)', () => {
  it('passes a row that matches any of the chosen values', () => {
    expect(matchesFilter('payments', team(['payments']))).toBe(true)
    expect(matchesFilter('identity', team(['payments', 'identity']))).toBe(true)
    expect(matchesFilter('identity', team(['payments']))).toBe(false)
  })

  it('with nothing chosen, passes every row', () => {
    expect(matchesFilter('identity', team([]))).toBe(true)
    expect(matchesFilter(undefined, team([]))).toBe(true)
  })

  it('a typed filter applies its type to each value', () => {
    expect(matchesFilter(5, { fieldName: ['seats'], fieldType: 'number', fieldValue: ['3', '5'] })).toBe(true)
    expect(matchesFilter(['payments', 'search'], { fieldName: ['teams'], fieldType: 'string', fieldValue: ['sea'] })).toBe(true)
  })

  it('a value that is not text is compared as it is written, never thrown on', () => {
    expect(matchesFilter(5, team('5'))).toBe(true)
    expect(matchesFilter([1, 2], team('2'))).toBe(true)
  })

  it('CONTROL: a date range is a pair, not a choice of values', () => {
    const range = [dayjs('2026-12-01'), dayjs('2026-12-31')]
    expect(matchesFilter('2026-12-15', { fieldName: ['day'], fieldValue: range })).toBe(true)
    expect(matchesFilter('2027-01-15', { fieldName: ['day'], fieldValue: range })).toBe(false)
  })
})
