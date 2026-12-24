/**
 * What the export does with `X-Snowplow-Stage-Outcomes` (snowplow 1.12.98): a failed or cut step asks before saving, a step the person may
 * not read saves with a note, and an absent header (older snowplow, or a POST that reports none) is exactly the export of before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { completenessOf, STAGE_OUTCOMES_HEADER } from './tableExportOutcomes'
import { runExport } from './tableExportRun'

vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'tok' }))

let delivered: string[] = []
const deliver = (_blob: Blob, filename: string) => { delivered.push(filename) }
const rows = (...reasons: string[]) => JSON.stringify(reasons.map((reason, at) => ({ name: `s${at}`, ok: false, reason })))
const reply = (outcomes: string | null, status = 200): typeof fetch => () => Promise.resolve(new Response('a,b\n1,2\n', { headers: outcomes === null ? {} : { [STAGE_OUTCOMES_HEADER]: outcomes }, status }))

beforeEach(() => { delivered = [] })
afterEach(() => { vi.restoreAllMocks() })

describe('completenessOf', () => {
  it('reads the three answers, and the unknown as failed', () => {
    expect(completenessOf(null)).toBe('complete')
    expect(completenessOf('[]')).toBe('complete')
    expect(completenessOf(rows('WriteRefused', 'NotInstalled', 'StageNotExecuted'))).toBe('complete')
    expect(completenessOf(rows('Forbidden', 'NotFoundForRequester'))).toBe('denied')
    expect(completenessOf(rows('Timeout'))).toBe('failed')
    expect(completenessOf(rows('Error'))).toBe('failed')
    expect(completenessOf(rows('Forbidden', 'Timeout'))).toBe('failed')
    expect(completenessOf(rows('SomethingNewer'))).toBe('failed')
    expect(completenessOf('{"truncated":true,"failed":9}')).toBe('failed')
    expect(completenessOf('not json')).toBe('failed')
  })
})

describe('an export whose steps did not all succeed', () => {
  it('a failed step asks first, and nothing is saved when the person says no', async () => {
    const confirmIncomplete = vi.fn(() => Promise.resolve(false))
    const outcome = await runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete, deliver, fetch: reply(rows('Error')) })
    expect(confirmIncomplete).toHaveBeenCalledTimes(1)
    expect(outcome).toEqual({ cancelled: true, message: '', ok: false })
    expect(delivered).toEqual([])
  })

  it('a timed-out step asks, and yes saves the file already fetched, with no second request', async () => {
    const fetcher = vi.fn(reply(rows('Timeout')))
    const outcome = await runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete: () => Promise.resolve(true), deliver, fetch: fetcher })
    expect(outcome).toEqual({ incomplete: 'failed', ok: true, truncated: false })
    expect(delivered).toEqual(['p.csv'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('a failed step with nobody to ask saves nothing', async () => {
    const outcome = await runExport('http://sp/export', null, 'csv', 'p.csv', { deliver, fetch: reply(rows('Error')) })
    expect(outcome.ok).toBe(false)
    expect(delivered).toEqual([])
  })

  it('a denied step saves the file and says it may be incomplete, without asking', async () => {
    const confirmIncomplete = vi.fn(() => Promise.resolve(false))
    const outcome = await runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete, deliver, fetch: reply(rows('Forbidden')) })
    expect(confirmIncomplete).not.toHaveBeenCalled()
    expect(outcome).toEqual({ incomplete: 'denied', ok: true, truncated: false })
    expect(delivered).toEqual(['p.csv'])
  })

  it('no header, an empty list, or only by-design stages: saved as before, nothing asked or said', async () => {
    const confirmIncomplete = vi.fn(() => Promise.resolve(false))
    const headers = [null, '[]', rows('WriteRefused')]
    const outcomes = await Promise.all(headers.map((header) => runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete, deliver, fetch: reply(header) })))
    expect(outcomes).toEqual(headers.map(() => ({ ok: true, truncated: false })))
    expect(confirmIncomplete).not.toHaveBeenCalled()
    expect(delivered).toHaveLength(3)
  })

  it('a 2xx that is not 200 is asked about like a failed step', async () => {
    const confirmIncomplete = vi.fn(() => Promise.resolve(false))
    await runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete, deliver, fetch: reply(null, 206) })
    expect(confirmIncomplete).toHaveBeenCalledTimes(1)
  })

  it('any other error from the server is an error with no file, as before, and asks nothing', async () => {
    const confirmIncomplete = vi.fn(() => Promise.resolve(true))
    const outcome = await runExport('http://sp/export', null, 'csv', 'p.csv', { confirmIncomplete, deliver, fetch: reply(null, 502) })
    expect(outcome.ok).toBe(false)
    expect(confirmIncomplete).not.toHaveBeenCalled()
    expect(delivered).toEqual([])
  })
})
