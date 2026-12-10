// @vitest-environment jsdom
/**
 * Dates and ages are written in the language in force: the one the person chose, else the browser's.
 * A call with no `locale` follows `setLocale`, and a component showing one re-renders when it changes.
 */
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import TimeText from '../components/TimeText/TimeText'
import { setLocale } from '../i18n'

import { formatAge, formatAgo, formatDate, formatFull, formatMoment } from './dateFormat'

const NOW = Date.parse('2026-11-25T15:00:00Z')
const ROME = { now: NOW, timeZone: 'Europe/Rome' }
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString()
const HOUR = 3600

afterEach(async () => { await setLocale('en') })

describe('English, the default', () => {
  it('is unchanged', () => {
    expect(formatAgo(ago(6 * HOUR), ROME)).toBe('6 hours ago')
    expect(formatAge(ago(6 * HOUR), ROME)).toBe('6 hours')
    expect(formatAgo(ago(10), ROME)).toBe('just now')
    expect(formatDate('2026-11-04T10:10:00Z', ROME)).toBe('4 Nov')
  })
})

describe('Italian', () => {
  it('writes ages, moments and full dates in Italian', async () => {
    await setLocale('it')
    expect(formatAgo(ago(6 * HOUR), ROME)).toBe('6 ore fa')
    expect(formatAge(ago(6 * HOUR), ROME)).toBe('6 ore')
    expect(formatMoment('2026-11-04T10:10:00Z', ROME)).toMatch(/^4 nov, 11:10$/)
    expect(formatFull('2026-11-04T10:10:27Z', ROME)).toMatch(/^mer 4 novembre 2026, 11:10:27 \(UTC\+1\)$/)
  })

  it('says "just now" from the catalog', async () => {
    await setLocale('it')
    expect(formatAgo(ago(10), ROME)).toBe('adesso')
  })

  it('lets a caller pin a locale over the one in force', async () => {
    await setLocale('it')
    expect(formatAgo(ago(6 * HOUR), { ...ROME, locale: 'en' })).toBe('6 hours ago')
    expect(formatAgo(ago(10), { ...ROME, locale: 'en' })).toBe('just now')
  })
})

describe('a component showing a time', () => {
  it('re-renders in the new language when it is switched', async () => {
    render(<TimeText form='ago' options={ROME} value={ago(6 * HOUR)} />)
    expect(screen.getByText('6 hours ago')).toBeTruthy()
    await act(async () => { await setLocale('it') })
    expect(screen.getByText('6 ore fa')).toBeTruthy()
    await act(async () => { await setLocale('en') })
    expect(screen.getByText('6 hours ago')).toBeTruthy()
  })
})
