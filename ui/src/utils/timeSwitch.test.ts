/**
 * Time switches decided in the browser (utils/timeSwitch): `{until:}`, `{from:}`, `{count:}`, `showFrom` / `showUntil`.
 */
import { describe, expect, it } from 'vitest'

import { resolveTimeSwitches, resolveTimeSwitchText } from './timeSwitch'

const at = (iso: string) => Date.parse(iso)
const END = '2026-12-02T12:00:00Z'
const text = (value: string, now: string, timeZone?: string) => resolveTimeSwitchText(value, { now: at(now), timeZone })

describe('{until:} and {from:}', () => {
  const token = `plan {until:${END}|trial}{from:${END}|ended}`

  it('flips at the instant: before, exactly at, after', () => {
    expect(text(token, '2026-12-02T11:59:59.999Z').value).toBe('plan trial')
    expect(text(token, END).value).toBe('plan ended')
    expect(text(token, '2026-12-02T12:00:00.001Z').value).toBe('plan ended')
  })

  it('names the next instant it would be different, and none once past', () => {
    expect(text(token, '2026-12-02T11:00:00Z').nextAt).toBe(at(END))
    expect(text(token, '2026-12-02T13:00:00Z').nextAt).toBeNull()
  })

  it('writes a colour or an icon value as it writes a sentence', () => {
    expect(text(`{until:${END}|blue}{from:${END}|gray}`, '2026-12-02T11:00:00Z').value).toBe('blue')
    expect(text(`{until:${END}|fa-hourglass-half}{from:${END}|fa-hourglass-end}`, '2026-12-03T00:00:00Z').value).toBe('fa-hourglass-end')
  })

  it('nests: an {ago:} stays for the text widget, a switch inside a switch is decided too', () => {
    const nested = `{until:${END}|Trial ends {ago:${END}}}{from:${END}|Your trial has ended}`
    expect(text(nested, '2026-12-02T11:00:00Z').value).toBe(`Trial ends {ago:${END}}`)
    expect(text(nested, '2026-12-02T13:00:00Z').value).toBe('Your trial has ended')
    const warn = '2026-12-01T12:00:00Z'
    const staged = `{until:${END}|{until:${warn}|blue}{from:${warn}|orange}}{from:${END}|red}`
    expect(text(staged, '2026-11-30T00:00:00Z').value).toBe('blue')
    expect(text(staged, '2026-12-01T13:00:00Z').value).toBe('orange')
    expect(text(staged, '2026-12-02T13:00:00Z').value).toBe('red')
  })

  it('writes an escaped brace and backslash inside a switch only', () => {
    expect(text(`{from:${END}|a \\{b\\} \\\\ c}`, '2026-12-03T00:00:00Z').value).toBe('a {b} \\ c')
    expect(text('plain \\{ text', '2026-12-03T00:00:00Z').value).toBe('plain \\{ text')
    // An escaped token is not a token.
    expect(text(`\\{from:${END}|x}`, '2026-12-03T00:00:00Z').value).toBe(`\\{from:${END}|x}`)
  })

  it('leaves what it cannot read as written', () => {
    expect(text('{until:2026-13-45T99:99:99Z|x}', '2026-12-02T00:00:00Z').value).toBe('{until:2026-13-45T99:99:99Z|x}')
    expect(text(`{until:${END}|never closed`, '2026-12-02T00:00:00Z').value).toBe(`{until:${END}|never closed`)
    expect(text(`{until:${END} no bar}`, '2026-12-02T00:00:00Z').value).toBe(`{until:${END} no bar}`)
  })

  it('returns the very string when there is nothing to read', () => {
    const plain = 'Good {localTimeOfDay}, created {ago:2026-11-04T10:10:27Z}'
    expect(text(plain, END).value).toBe(plain)
    expect(text(plain, END).nextAt).toBeNull()
  })
})

describe('{count:}', () => {
  const NOW = '2026-12-02T10:00:00Z'

  it('today is the VIEWER\'s day: the same instants are today in Rome and not in UTC', () => {
    // 23:30Z on the 1st is 00:30 on the 2nd in Rome (UTC+1), still the 1st in UTC; 23:30Z on the 2nd is the 3rd in Rome.
    const list = '2026-12-01T23:30:00Z,2026-12-02T08:00:00Z,2026-12-02T23:30:00Z,2026-12-01T12:00:00Z'
    expect(text(`{count:today:${list}}`, NOW, 'UTC').value).toBe('2')
    expect(text(`{count:today:${list}}`, NOW, 'Europe/Rome').value).toBe('2')
    expect(text(`{count:today:${list}}`, NOW, 'America/Los_Angeles').value).toBe('2')
    expect(text('{count:today:2026-12-01T23:30:00Z}', NOW, 'Europe/Rome').value).toBe('1')
    expect(text('{count:today:2026-12-01T23:30:00Z}', NOW, 'UTC').value).toBe('0')
    expect(text('{count:today:2026-12-02T23:30:00Z}', NOW, 'Europe/Rome').value).toBe('0')
    expect(text('{count:today:2026-12-02T23:30:00Z}', NOW, 'UTC').value).toBe('1')
  })

  it('a date alone is that calendar day, in any zone', () => {
    expect(text('{count:today:2026-12-02,2026-12-01,2026-12-03}', NOW, 'Pacific/Auckland').value).toBe('1')
    expect(text('{count:today:2026-12-02}', NOW, 'America/Los_Angeles').value).toBe('1')
  })

  it('names the next local midnight as the next instant (23:00Z in Rome in winter)', () => {
    expect(text('{count:today:2026-12-02T08:00:00Z}', NOW, 'Europe/Rome').nextAt).toBe(at('2026-12-02T23:00:00Z'))
    expect(text('{count:today:2026-12-02T08:00:00Z}', NOW, 'UTC').nextAt).toBe(at('2026-12-03T00:00:00Z'))
  })

  it('a day with a DST change still ends at its own midnight (Rome, 25 hours on 25 Oct 2026)', () => {
    // 25 Oct: clocks go back at 01:00Z, so the day is 25 hours long and ends at 23:00Z (00:00 CET on the 26th).
    expect(text('{count:today:}', '2026-10-24T23:00:00Z', 'Europe/Rome').nextAt).toBe(at('2026-10-25T23:00:00Z'))
    // 29 Mar: clocks go forward, the day is 23 hours long and ends at 22:00Z (00:00 CEST on the 30th).
    expect(text('{count:today:}', '2026-03-28T23:00:00Z', 'Europe/Rome').nextAt).toBe(at('2026-03-29T22:00:00Z'))
  })

  it('does not count a time that does not parse; an empty list is 0; a malformed token is left', () => {
    expect(text('{count:today:2026-12-02T09:00:00Z,soon,5,,2026-13-45}', NOW, 'UTC').value).toBe('1')
    expect(text('{count:today:}', NOW, 'UTC').value).toBe('0')
    expect(text('{count:within(24h):2026-12-02T09:00:00Z}', NOW).value).toBe('{count:within(24h):2026-12-02T09:00:00Z}')
  })

  it('sits in a sentence, and inside a switch', () => {
    expect(text('(3 of {count:today:2026-12-02T08:00:00Z} new today)', NOW, 'UTC').value).toBe('(3 of 1 new today)')
    expect(text(`{from:${END}|{count:today:2026-12-02T08:00:00Z} ended}`, '2026-12-02T13:00:00Z', 'UTC').value).toBe('1 ended')
  })
})

describe('showFrom and showUntil', () => {
  const tree = { items: [{ resourceRefId: 'open', showUntil: END }, { resourceRefId: 'ended', showFrom: END }, { resourceRefId: 'always' }] }

  it('keeps the entries whose window holds now', () => {
    expect(resolveTimeSwitches(tree, { now: at('2026-12-02T11:59:59.999Z') }).value.items.map((item) => item.resourceRefId)).toEqual(['open', 'always'])
    expect(resolveTimeSwitches(tree, { now: at(END) }).value.items.map((item) => item.resourceRefId)).toEqual(['ended', 'always'])
  })

  it('a window with both ends', () => {
    const window = { items: [{ resourceRefId: 'w', showFrom: '2026-12-01T12:00:00Z', showUntil: END }] }
    expect(resolveTimeSwitches(window, { now: at('2026-11-30T00:00:00Z') }).value.items).toEqual([])
    expect(resolveTimeSwitches(window, { now: at('2026-12-01T13:00:00Z') }).value.items).toHaveLength(1)
    expect(resolveTimeSwitches(window, { now: at('2026-12-03T00:00:00Z') }).value.items).toEqual([])
    expect(resolveTimeSwitches(window, { now: at('2026-11-30T00:00:00Z') }).nextAt).toBe(at('2026-12-01T12:00:00Z'))
    expect(resolveTimeSwitches(window, { now: at('2026-12-01T13:00:00Z') }).nextAt).toBe(at(END))
  })

  it('a value that does not parse is ignored: the entry stays', () => {
    const odd = { items: [{ resourceRefId: 'x', showFrom: 'tomorrow', showUntil: 5 }] }
    expect(resolveTimeSwitches(odd, { now: at(END) }).value).toBe(odd)
  })

  it('names the soonest next instant among the entries', () => {
    expect(resolveTimeSwitches(tree, { now: at('2026-12-02T11:00:00Z') }).nextAt).toBe(at(END))
    expect(resolveTimeSwitches(tree, { now: at('2026-12-02T13:00:00Z') }).nextAt).toBeNull()
  })

  it('writes the strings of the entries it keeps', () => {
    const data = { items: [{ label: `{until:${END}|open}`, resourceRefId: 'a' }] }
    expect(resolveTimeSwitches(data, { now: at('2026-12-03T00:00:00Z') }).value.items[0].label).toBe('')
  })
})

describe('a tree with nothing to decide', () => {
  it('comes back as the very object, with no next instant', () => {
    const tree = { a: [{ b: 'created {ago:2026-11-04T10:10:27Z}' }], c: { d: 1 } }
    const resolved = resolveTimeSwitches(tree, { now: at(END) })
    expect(resolved.value).toBe(tree)
    expect(resolved.nextAt).toBeNull()
  })

  it('writes strings at any depth, leaving the siblings it did not change the same objects', () => {
    const untouched = { x: 1 }
    const tree = { a: { b: `{from:${END}|late}` }, other: untouched }
    const resolved = resolveTimeSwitches(tree, { now: at('2026-12-03T00:00:00Z') })
    expect(resolved.value).toEqual({ a: { b: 'late' }, other: { x: 1 } })
    expect(resolved.value.other).toBe(untouched)
  })
})

describe('{count:} as a message param (`<field>Params`)', () => {
  const TOKEN = '{count:today:2026-12-02T08:00:00Z,2026-12-02T09:00:00Z,2026-12-01T09:00:00Z}'
  const run = (tree: unknown, now = '2026-12-02T11:00:00Z') => resolveTimeSwitches(tree, { now: at(now), timeZone: 'UTC' })

  it('is the NUMBER it counts, so a plural can read it', () => {
    expect(run({ label: 'x', labelKey: 'k', labelParams: { today: TOKEN } }).value).toEqual({ label: 'x', labelKey: 'k', labelParams: { today: 2 } })
  })

  it('names the next instant it would be different: the day turning', () => {
    expect(run({ labelParams: { today: TOKEN } }).nextAt).toBe(at('2026-12-03T00:00:00Z'))
  })

  it('counts a day with none as the number 0, not the text "0"', () => {
    expect(run({ labelParams: { today: TOKEN } }, '2026-12-05T11:00:00Z').value).toEqual({ labelParams: { today: 0 } })
  })

  it('leaves every other param as ever: a token inside text stays text, a plain value is untouched', () => {
    const value = run({ labelParams: { n: 3, note: `today: ${TOKEN}`, plain: 'a' } }).value as { labelParams: Record<string, unknown> }
    expect(value.labelParams).toEqual({ n: 3, note: 'today: 2', plain: 'a' })
  })

  it('applies only to a `<field>Params` object: the same token elsewhere is the text it always was', () => {
    expect(run({ label: TOKEN, other: { today: TOKEN } }).value).toEqual({ label: '2', other: { today: '2' } })
  })
})
