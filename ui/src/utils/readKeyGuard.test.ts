// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { alternatingNames, CHANGES_TO_STOP, firstReport, markPersonAction, noteCommit, observeReadKey, resetReadKeyGuard, REST_AFTER_QUIET_COMMITS, retryReadKey, RETURNS_TO_STOP } from './readKeyGuard'

const WIDGET = '/call?name=costs-month'
let owner: object
const nothingCached = () => false
const observe = (key: string, hasContent: (key: string) => boolean = nothingCached) => observeReadKey(owner, WIDGET, key, hasContent, '/costs')

beforeEach(() => {
  resetReadKeyGuard()
  owner = {}
})

describe('the read-loop guard', () => {
  it('lets a first load settle: each default makes a new key, none goes back', () => {
    const keys = ['', '{"month":"2026-12"}', '{"month":"2026-12","range":"1d"}', '{"month":"2026-12","range":"1d","from":"x"}']
    for (const key of keys) { expect(observe(key).stopped).toBe(false) }
    // and renders that repeat the settled key are no change at all
    for (let render = 0; render < 500; render++) { expect(observe(keys.at(-1) ?? '').stopped).toBe(false) }
  })

  it('stops a widget whose key goes back and forth with nobody acting, and holds the last key that had content', () => {
    const cached = new Set(['B'])
    const seen: boolean[] = []
    for (const key of ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B']) { seen.push(observe(key, (candidate) => cached.has(candidate)).stopped) }
    expect(seen.indexOf(true)).toBeGreaterThan(-1)
    // A, B, then A (1st return), B (2nd), A (3rd): stopped at the fifth render
    expect(seen.indexOf(true)).toBe(RETURNS_TO_STOP + 1)
    const after = observe('A', (candidate) => cached.has(candidate))
    expect(after.stopped).toBe(true)
    expect(after.holdKey).toBe('B')
    // the reading goes on changing key, the held one does not
    expect(observe('B', (candidate) => cached.has(candidate)).holdKey).toBe('B')
  })

  it('reports once, with the widget, the page and the NAMES of the parameters that alternated, never their values', () => {
    const month = '{"month":"2026-12","who":"ada"}'
    const reports = ['{"who":"ada"}', month, '{"who":"ada"}', month, '{"who":"ada"}', month, '{"who":"ada"}'].map((key) => observe(key).report).filter(Boolean)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ names: ['month'], page: '/costs', widget: WIDGET })
    expect(JSON.stringify(reports[0])).not.toContain('2026-12')
    expect(JSON.stringify(reports[0])).not.toContain('ada')
  })

  it('reports once per widget and page, also when Try again starts the loop again; another page reports again', () => {
    const owner = {}
    const report = { changes: 5, names: ['month'], page: '/costs', returns: 3, widget: WIDGET }
    expect(firstReport(owner, report)).toBe(true)
    retryReadKey(owner, WIDGET)
    expect(firstReport(owner, report)).toBe(false)
    expect(firstReport(owner, { ...report, page: '/other' })).toBe(true)
  })

  it('names the parameters whose value differs between keys', () => {
    expect(alternatingNames(['', '{"month":"a"}', '{"month":"a","range":"1d"}', '{"range":"1d"}'])).toEqual(['month', 'range'])
    expect(alternatingNames(['{"who":"x"}', '{"who":"x","q":"1"}'])).toEqual(['q'])
    expect(alternatingNames(['not json', ''])).toEqual([])
  })

  it('stops a key that never repeats and never settles', () => {
    let stopped = false
    for (let count = 0; count <= CHANGES_TO_STOP && !stopped; count++) { stopped = observe(`k${count}`).stopped }
    expect(stopped).toBe(true)
  })

  it('CONTROL: a page with many legitimate changes never stops, because each follows something the person did', () => {
    // typing in a search box: every keystroke is an action and a new key, and the person may delete and retype, so keys come back
    let text = ''
    for (let keystroke = 0; keystroke < 400; keystroke++) {
      markPersonAction()
      text = keystroke % 7 === 6 ? text.slice(0, -3) : `${text}${String.fromCharCode(97 + (keystroke % 26))}`
      expect(observe(`{"q":"${text}"}`).stopped).toBe(false)
    }
  })

  it('CONTROL: a person flipping between two months many times is not a loop', () => {
    for (let flip = 0; flip < 200; flip++) {
      markPersonAction()
      expect(observe(flip % 2 ? '{"month":"2026-11"}' : '{"month":"2026-12"}').stopped).toBe(false)
    }
  })

  it('CONTROL: a page nobody touches, that changes a key now and then and comes to rest in between, never reaches the limits', () => {
    // 200 legitimate changes with nobody clicking: each is followed by renders with nothing in flight and no change, which is rest.
    for (let change = 0; change < 200; change++) {
      expect(observe(`{"tick":${change % 3}}`).stopped).toBe(false)
      // the first render after a change still sees the change, the next REST_AFTER_QUIET_COMMITS are quiet
      for (let quiet = 0; quiet <= REST_AFTER_QUIET_COMMITS; quiet++) { noteCommit(true) }
    }
  })

  it('a loop never comes to rest: some render in every few has a key change, or a read in flight', () => {
    let stopped = false
    for (let turn = 0; turn < 50 && !stopped; turn++) {
      stopped = observe(turn % 2 ? 'A' : 'B').stopped
      // two or three renders per turn, as a loop has, with nothing in flight (answers from the cache)
      noteCommit(true)
      noteCommit(true)
    }
    expect(stopped).toBe(true)
    // and with a read in flight no render counts as quiet at all
    resetReadKeyGuard()
    for (let render = 0; render < 100; render++) { noteCommit(false) }
    for (const key of ['A', 'B', 'A', 'B', 'A']) { observe(key) }
    expect(observe('B').stopped).toBe(true)
  })

  it('lifts the stop when the person acts, and counts afresh', () => {
    for (const key of ['A', 'B', 'A', 'B', 'A', 'B']) { observe(key) }
    expect(observe('A').stopped).toBe(true)
    markPersonAction()
    expect(observe('B').stopped).toBe(false)
    // the page must loop again to be stopped again
    for (const key of ['A', 'B']) { expect(observe(key).stopped).toBe(false) }
  })

  it('"Try again" lifts it at once', () => {
    for (const key of ['A', 'B', 'A', 'B', 'A', 'B']) { observe(key) }
    expect(observe('A').stopped).toBe(true)
    retryReadKey(owner, WIDGET)
    expect(observe('A').stopped).toBe(false)
  })

  it('counts each widget by itself, and each query cache by itself', () => {
    for (const key of ['A', 'B', 'A', 'B', 'A', 'B']) { observe(key) }
    expect(observeReadKey(owner, '/call?name=other', 'A', nothingCached, '/costs').stopped).toBe(false)
    expect(observeReadKey({}, WIDGET, 'A', nothingCached, '/costs').stopped).toBe(false)
  })
})
