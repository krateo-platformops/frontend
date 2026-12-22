import { beforeEach, describe, expect, it } from 'vitest'

import { CHANGES_TO_STOP, markPersonAction, observeReadKey, resetReadKeyGuard, retryReadKey, RETURNS_TO_STOP } from './readKeyGuard'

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

  it('reports once, with the widget, the page and the keys that alternated', () => {
    const reports = ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'A'].map((key) => observe(key).report).filter(Boolean)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ page: '/costs', widget: WIDGET })
    expect(reports[0]?.keys).toEqual(['A', 'B', 'A', 'B', 'A'])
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
