import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../i18n'

import { DISPLAY_NAME_TOKEN, LOCAL_TIME_OF_DAY_TOKEN, GREETING_TOKEN, localGreeting, localTimeOfDay, resolveLocalTokens, viewerDisplayName } from './localTokens'

/** A Date at a fixed LOCAL hour (minutes/seconds irrelevant to the bucketing). */
const atHour = (hour: number): Date => new Date(2026, 0, 1, hour, 0, 0)

describe('localTimeOfDay', () => {
  it('buckets <12 as morning', () => {
    expect(localTimeOfDay(atHour(0))).toBe('morning')
    expect(localTimeOfDay(atHour(9))).toBe('morning')
    expect(localTimeOfDay(atHour(11))).toBe('morning')
  })

  it('buckets 12..17 as afternoon', () => {
    expect(localTimeOfDay(atHour(12))).toBe('afternoon')
    expect(localTimeOfDay(atHour(14))).toBe('afternoon')
    expect(localTimeOfDay(atHour(17))).toBe('afternoon')
  })

  it('buckets >=18 as evening', () => {
    expect(localTimeOfDay(atHour(18))).toBe('evening')
    expect(localTimeOfDay(atHour(23))).toBe('evening')
  })
})

describe('resolveLocalTokens', () => {
  it('replaces the {localTimeOfDay} token with the current browser-local bucket', () => {
    // The greeting case: jq emits "Good {localTimeOfDay}, Admin"; the widget resolves it
    // client-side so it reflects the viewer's clock, not snowplow's frozen server `now`.
    const out = resolveLocalTokens(`Good ${LOCAL_TIME_OF_DAY_TOKEN}, Admin`)
    expect(out).toMatch(/^Good (morning|afternoon|evening), Admin$/)
    expect(out).not.toContain(LOCAL_TIME_OF_DAY_TOKEN)
  })

  it('replaces EVERY occurrence of the token', () => {
    const out = resolveLocalTokens(`${LOCAL_TIME_OF_DAY_TOKEN}/${LOCAL_TIME_OF_DAY_TOKEN}`)
    expect(out).not.toContain(LOCAL_TIME_OF_DAY_TOKEN)
    expect(out).toMatch(/^(morning|afternoon|evening)\/(morning|afternoon|evening)$/)
  })

  it('returns token-free text unchanged (no needless allocation path)', () => {
    expect(resolveLocalTokens('Welcome')).toBe('Welcome')
  })

  it('passes a non-string (undefined) through unchanged', () => {
    expect(resolveLocalTokens(undefined)).toBeUndefined()
  })
})

describe('viewerDisplayName (pure name-or-fallback)', () => {
  it('returns the displayName when it is a non-blank string', () => {
    expect(viewerDisplayName('Jordan')).toBe('Jordan')
  })

  it('is undefined for undefined / empty / whitespace-only (the greeting then ends before the name)', () => {
    expect(viewerDisplayName(undefined)).toBeUndefined()
    expect(viewerDisplayName('')).toBeUndefined()
    expect(viewerDisplayName('   ')).toBeUndefined()
  })
})

// A5 greeting client-render: under api.SNOWPLOW_IDENTITY_INJECTION the frontend stops volunteering
// identity to snowplow, so the greeting name is resolved in the browser from the login state
// (localStorage `K_user` via getUserInfo). The node test env has no localStorage → stub getItem.
const stubUser = (displayName?: string) => {
  const raw = displayName === undefined ? null : JSON.stringify({ user: { displayName } })
  vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'K_user' ? raw : null) })
}

describe('resolveLocalTokens — {displayName} (greeting client-render)', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('replaces {displayName} with the login name from localStorage', () => {
    stubUser('Jordan')
    const out = resolveLocalTokens(`Good ${LOCAL_TIME_OF_DAY_TOKEN}, ${DISPLAY_NAME_TOKEN}`)
    expect(out).toMatch(/^Good (morning|afternoon|evening), Jordan$/)
    expect(out).not.toContain(DISPLAY_NAME_TOKEN)
  })

  it('with no name the sentence ends after the greeting: "Good <bucket>", no "there" and no dangling comma', () => {
    stubUser(undefined)
    expect(resolveLocalTokens(`Good ${LOCAL_TIME_OF_DAY_TOKEN}, ${DISPLAY_NAME_TOKEN}`))
      .toMatch(/^Good (morning|afternoon|evening)$/)
  })

  it('with no name, in Italian too: "Buonasera", not "Buonasera, there"', async () => {
    await setLocale('it')
    stubUser(undefined)
    vi.useFakeTimers()
    vi.setSystemTime(atHour(20))
    expect(resolveLocalTokens(`${GREETING_TOKEN}, ${DISPLAY_NAME_TOKEN}`)).toBe('Buonasera')
    expect(resolveLocalTokens(`${GREETING_TOKEN}, ${DISPLAY_NAME_TOKEN}!`)).toBe('Buonasera!')
    vi.useRealTimers()
    await setLocale('en')
  })

  it('a blank name counts as none', () => {
    stubUser('   ')
    expect(resolveLocalTokens(`Hello ${DISPLAY_NAME_TOKEN}`)).toBe('Hello')
  })
})

describe('{greeting}: the whole phrase, from the catalog, by the viewer\'s hour', () => {
  afterEach(async () => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    await setLocale('en')
  })

  const phrases: Array<[string, number, string, string]> = [
    ['the last hour of the night', 0, 'Good morning', 'Buongiorno'],
    ['the last hour before noon', 11, 'Good morning', 'Buongiorno'],
    ['noon', 12, 'Good afternoon', 'Buon pomeriggio'],
    ['the last afternoon hour', 17, 'Good afternoon', 'Buon pomeriggio'],
    ['six in the evening', 18, 'Good evening', 'Buonasera'],
    ['late evening', 23, 'Good evening', 'Buonasera'],
  ]

  it.each(phrases)('%s (hour %i): English and Italian', async (_name, hour, english, italian) => {
    await setLocale('en')
    expect(localGreeting(atHour(hour))).toBe(english)
    await setLocale('it')
    expect(localGreeting(atHour(hour))).toBe(italian)
  })

  it('a catalog-resolved title "{greeting}, {displayName}" reads "Buonasera, admin"', async () => {
    await setLocale('it')
    stubUser('admin')
    vi.useFakeTimers()
    vi.setSystemTime(atHour(20))
    expect(resolveLocalTokens(`${GREETING_TOKEN}, ${DISPLAY_NAME_TOKEN}`)).toBe('Buonasera, admin')
    await setLocale('en')
    expect(resolveLocalTokens(`${GREETING_TOKEN}, ${DISPLAY_NAME_TOKEN}`)).toBe('Good evening, admin')
  })

  it('CONTROL: {localTimeOfDay} still writes its English word, whatever the language', async () => {
    await setLocale('it')
    vi.useFakeTimers()
    vi.setSystemTime(atHour(20))
    expect(resolveLocalTokens(`Good ${LOCAL_TIME_OF_DAY_TOKEN}`)).toBe('Good evening')
  })

  it('text with no {greeting} is left as written', () => {
    expect(resolveLocalTokens('Welcome')).toBe('Welcome')
  })
})
