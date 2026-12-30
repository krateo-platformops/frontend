// @vitest-environment jsdom
/** `widgetData.sessionPick`: what the browser counts from the server's times with the previous sign-in the session holds. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { applySessionPick, sessionDayWanted, sessionPickValues } from './sessionPick'
import { adoptStoredPerson, writeSignIn } from './signInSession'

const at = (iso: string) => Date.parse(iso)
const PREVIOUS = '2026-12-20T10:00:00Z'
const NOW = at('2026-12-26T09:00:00Z')

const hold = (previousLogin?: unknown) => {
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { username: 'ada' }, ...(previousLogin === undefined ? {} : { previousLogin }) }))
}

const data = (times: number[], minus?: number[]) => ({
  dataSource: [{ description: 'new incidents', descriptionParams: { count: 0 } }],
  sessionPick: [{ into: 'dataSource.0.descriptionParams.count', minus, removeWhenZero: 'dataSource.0', times, value: 'previousLogin' }],
})

const counted = (times: number[], minus?: number[]) => applySessionPick(data(times, minus), NOW) as unknown as { dataSource: { descriptionParams: { count: number } }[] }

afterEach(() => {
  localStorage.clear()
  adoptStoredPerson()
})

describe('applySessionPick', () => {
  it('counts the times strictly after the value, equal times each', () => {
    hold(PREVIOUS)
    const later = at('2026-12-21T00:00:00Z')
    expect(counted([at('2026-12-19T00:00:00Z'), later, later, later, at('2026-12-22T00:00:00Z'), at('2026-12-22T00:00:00Z')]).dataSource[0].descriptionParams.count).toBe(5)
  })

  it('does not count a time equal to the value, and does count one a millisecond later', () => {
    hold(PREVIOUS)
    expect(counted([at(PREVIOUS)]).dataSource).toEqual([])
    expect(counted([at(PREVIOUS), at(PREVIOUS) + 1]).dataSource[0].descriptionParams.count).toBe(1)
  })

  it('subtracts the second list', () => {
    hold(PREVIOUS)
    // ready again = last change after the value, minus first ready after it
    const before = at('2026-12-01T00:00:00Z')
    const after = at('2026-12-23T00:00:00Z')
    expect(counted([after, after], [before, after]).dataSource[0].descriptionParams.count).toBe(1)
  })

  it('reads an offset as the same instant', () => {
    hold('2026-12-20T12:00:00+02:00')
    expect(counted([at(PREVIOUS), at(PREVIOUS) + 1]).dataSource[0].descriptionParams.count).toBe(1)
  })

  it.each([['no value', undefined], ['a value in the future', '2026-12-27T00:00:00Z'], ['an unreadable value', 'yesterday']])('draws no line with %s', (_, value) => {
    hold(value)
    expect(counted([at('2026-12-28T00:00:00Z'), at('2026-12-22T00:00:00Z')]).dataSource).toEqual([])
  })

  it('writes the value itself through format, and leaves the default without one', () => {
    const title = { sessionPick: [{ format: '{moment:{value}}', into: 'textParams.when', value: 'previousLogin' }], text: 'Since:' }
    expect(applySessionPick(title, NOW)).toEqual({ text: 'Since:' })
    hold(PREVIOUS)
    expect(applySessionPick(title, NOW)).toEqual({ text: 'Since:', textParams: { when: `{moment:${PREVIOUS}}` } })
  })

  it('removes several rows of one list by the positions the server wrote', () => {
    hold(PREVIOUS)
    const later = at('2026-12-21T00:00:00Z')
    const rows = {
      dataSource: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      sessionPick: [[], [later], []].map((times, index) => ({ into: `dataSource.${index}.count`, removeWhenZero: `dataSource.${index}`, times, value: 'previousLogin' })),
    }
    expect(applySessionPick(rows, NOW)).toEqual({ dataSource: [{ count: 1, id: 'b' }] })
  })

  it('returns the same object for a widget with no pick', () => {
    const plain = { text: 'x' }
    expect(applySessionPick(plain, NOW)).toBe(plain)
  })

  it('ignores a name that is not a session value, with a warning, and never writes a prototype', () => {
    hold(PREVIOUS)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const picked = { sessionPick: [{ into: 'token', value: 'accessToken' }, { into: '__proto__.polluted', value: 'previousLogin' }] }
    expect(sessionPickValues(picked)).toContain(PREVIOUS)
    expect(applySessionPick(picked, NOW)).toEqual({})
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('the value the pick reads, through the sign-ins of a session', () => {
  const answer = (username: string, previousLogin?: string) => ({ accessToken: 't', user: { username }, ...(previousLogin === undefined ? {} : { previousLogin }) })
  const count = () => (applySessionPick(data([at('2026-12-21T00:00:00Z')]), NOW) as unknown as { dataSource: unknown[] }).dataSource.length

  it('keeps it through a silent renewal', () => {
    writeSignIn(answer('ada', PREVIOUS))
    writeSignIn(answer('ada', '2026-12-25T00:00:00Z'), { renewal: true })
    expect(count()).toBe(1)
  })

  it('drops it at sign-out and for another person', () => {
    writeSignIn(answer('ada', PREVIOUS))
    writeSignIn(answer('bob'))
    expect(count()).toBe(0)
    writeSignIn(answer('ada', PREVIOUS))
    localStorage.removeItem('K_user')
    expect(count()).toBe(0)
  })
})

const DAY = 86_400_000
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const byDay = (times: number[]) => times.reduce<Record<string, number>>((map, time) => ({ ...map, [day(time)]: (map[day(time)] ?? 0) + 1 }), {})
const overview = (times: number[], minus: number[] = []) => ({
  dataSource: [{ count: 0 }],
  sessionPick: [{ days: byDay(times), into: 'dataSource.0.count', key: 'a', minusDays: byDay(minus), removeWhenZero: 'dataSource.0', value: 'previousLogin' }],
})
// what the server answers for one day
const dayAnswer = (of: string, times: number[], minus: number[] = []) => ({
  day: of,
  widgetData: {
    sessionPick: [{
      into: 'dataSource.0.count',
      key: 'a',
      later: times.filter((time) => day(time) > of).length,
      minus: minus.filter((time) => day(time) === of),
      minusLater: minus.filter((time) => day(time) > of).length,
      times: times.filter((time) => day(time) === of),
      value: 'previousLogin',
    }],
  },
})
type Counted = { dataSource: ({ count?: number; descriptionParams?: { count: number } } | undefined)[] }
const countIn = (result: unknown) => (result as Counted).dataSource[0]?.count ?? 0

describe('applySessionPick by day', () => {
  it('asks for the day of the value when a series has events on it, or nothing would be shown', () => {
    hold(PREVIOUS)
    expect(sessionDayWanted(overview([at('2026-12-20T00:00:00Z')]), NOW)).toBe('2026-12-20')
    expect(sessionDayWanted(overview([], [at('2026-12-20T23:59:59Z')]), NOW)).toBe('2026-12-20')
    expect(sessionDayWanted(overview([at('2026-12-21T00:00:00Z'), at('2026-12-19T23:59:59.999Z')]), NOW)).toBeUndefined()
    expect(sessionDayWanted(overview([at('2026-12-19T23:59:59.999Z')]), NOW)).toBe('2026-12-20')
  })

  // The first answer may be older than the last event: it may then count less for a while, never say "nothing" on its own.
  it('reads the day before it says nothing, when the first answer is older than the last event', () => {
    hold(PREVIOUS)
    const older = overview([at('2026-12-19T00:00:00Z')])
    expect(sessionDayWanted(older, NOW)).toBe('2026-12-20')
    const now = [at('2026-12-19T00:00:00Z'), at('2026-12-20T11:00:00Z')]
    expect(countIn(applySessionPick(older, NOW, dayAnswer('2026-12-20', now)))).toBe(1)
    const later = [at('2026-12-19T00:00:00Z'), at('2026-12-23T00:00:00Z')]
    expect(countIn(applySessionPick(older, NOW, dayAnswer('2026-12-20', later)))).toBe(1)
  })

  it('counts less, not nothing, when an older first answer has a later event but not the one of the day', () => {
    hold(PREVIOUS)
    const older = overview([at('2026-12-21T00:00:00Z')])
    expect(sessionDayWanted(older, NOW)).toBeUndefined()
    expect(countIn(applySessionPick(older, NOW))).toBe(1)
  })

  it('takes the UTC day of a value written with an offset', () => {
    hold('2026-12-21T01:00:00+02:00')
    expect(sessionDayWanted(overview([at('2026-12-20T08:00:00Z')]), NOW)).toBe('2026-12-20')
  })

  it('counts from the days alone when the day of the value has no event', () => {
    hold(PREVIOUS)
    expect(countIn(applySessionPick(overview([at('2026-12-19T23:59:59Z'), at('2026-12-21T00:00:00Z'), at('2026-12-22T00:00:00Z')]), NOW))).toBe(2)
  })

  it('draws no line for a series whose day was not read, never a count of the later days', () => {
    hold(PREVIOUS)
    const data = overview([at('2026-12-20T12:00:00Z'), at('2026-12-21T00:00:00Z')])
    expect(applySessionPick(data, NOW)).toEqual({ dataSource: [] })
    expect(applySessionPick(data, NOW, { day: '2026-12-20', widgetData: null })).toEqual({ dataSource: [] })
    expect(applySessionPick(data, NOW, dayAnswer('2026-12-19', [at('2026-12-19T12:00:00Z')]))).toEqual({ dataSource: [] })
    expect(applySessionPick(data, NOW, { day: '2026-12-20', widgetData: { sessionPick: [] } })).toEqual({ dataSource: [] })
  })

  it('never shows a negative difference', () => {
    hold(PREVIOUS)
    const later = at('2026-12-22T00:00:00Z')
    expect(applySessionPick(overview([], [later]), NOW)).toEqual({ dataSource: [] })
  })

  // Random records around midnight and over weeks, values on and next to their times: the split count equals counting the full list.
  it('equals counting the full list in 1,000 random cases, both forms', () => {
    let seed = 20261226
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647
      return seed % below
    }
    const start = at('2026-11-01T00:00:00Z')
    const moment = () => start + random(20) * DAY + [0, 1, DAY - 1, random(DAY), random(DAY)][random(5)]
    const tally = { dayRead: 0, lines: 0, none: 0 }
    for (let i = 0; i < 1000; i += 1) {
      // "ready again": a record's first and last time, first strictly before last, so the difference is never negative
      const records = Array.from({ length: random(40) }, () => [moment(), moment()].sort((left, right) => left - right)).filter(([first, last]) => first < last)
      const pairs = i % 2 === 0
      const times = pairs ? records.map(([, last]) => last) : Array.from({ length: random(40) }, moment)
      const minus = pairs ? records.map(([first]) => first) : []
      const all = [...times, ...minus]
      const value = all.length && random(2) ? all[random(all.length)] + [-1, 0, 1][random(3)] : moment()
      const expected = times.filter((time) => time > value).length - minus.filter((time) => time > value).length
      hold(new Date(value).toISOString())
      const first = overview(times, minus)
      const wanted = sessionDayWanted(first, NOW)
      const split = countIn(applySessionPick(first, NOW, wanted === undefined ? undefined : dayAnswer(wanted, times, minus)))
      const full = (applySessionPick(data(times, minus), NOW) as unknown as Counted).dataSource[0]?.descriptionParams?.count ?? 0
      expect([i, split, full]).toEqual([i, expected, expected])
      tally.dayRead += wanted === undefined ? 0 : 1
      tally[expected > 0 ? 'lines' : 'none'] += 1
    }
    // the cases cover both paths and both outcomes
    expect(Math.min(tally.dayRead, 1000 - tally.dayRead, tally.lines, tally.none)).toBeGreaterThan(50)
  })
})

describe('a series that was not read, or only half of it', () => {
  const entry = { into: 'dataSource.0.count', key: 'a', removeWhenZero: 'dataSource.0', value: 'previousLogin' }
  const DAY_AFTER = { '2026-12-21': 3 }
  const drawn = (pick: object, part?: { day: string; widgetData: unknown }) => applySessionPick({ dataSource: [{ count: 0 }], sessionPick: [pick] }, NOW, part)
  const ofDay = (series: object) => ({ day: '2026-12-20', widgetData: { sessionPick: [{ ...entry, ...series }] } })

  it('no counts at all: its line goes, and the value itself is written nowhere', () => {
    hold(PREVIOUS)
    expect(drawn(entry)).toEqual({ dataSource: [] })
    expect(drawn({ ...entry, removeWhenZero: undefined })).toEqual({ dataSource: [{ count: 0 }] })
    expect(drawn({ ...entry, key: undefined })).toEqual({ dataSource: [] })
  })

  it.each([
    ['days to subtract that are null', { days: DAY_AFTER, minusDays: null }],
    ['days to subtract that are missing beside another half of them', { days: DAY_AFTER, minusLater: 0 }],
    ['days to subtract and none to subtract from', { minusDays: DAY_AFTER }],
    ['times and a second list that is null', { minus: null, times: [NOW] }],
    ['a second list and no times', { minus: [] }],
  ])('%s: no line', (_what, series) => {
    hold(PREVIOUS)
    expect(drawn({ ...entry, ...series })).toEqual({ dataSource: [] })
  })

  it('half of the days: the day is read, and counts when it has both', () => {
    hold(PREVIOUS)
    const half = { ...entry, days: DAY_AFTER, minusDays: null }
    expect(sessionDayWanted({ sessionPick: [half] }, NOW)).toBe('2026-12-20')
    expect(drawn(half, ofDay({ later: 3, minus: [], minusLater: 1, times: [] }))).toEqual({ dataSource: [{ count: 2 }] })
    expect(drawn(half, ofDay({ later: 3, times: [] }))).toEqual({ dataSource: [] })
  })

  it('days with nothing to subtract are whole', () => {
    hold(PREVIOUS)
    expect(drawn({ ...entry, days: DAY_AFTER })).toEqual({ dataSource: [{ count: 3 }] })
  })
})
