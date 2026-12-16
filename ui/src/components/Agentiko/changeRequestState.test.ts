import { afterEach, describe, expect, it, vi } from 'vitest'

import { pullRequestName } from './builderPublishStatus'
import { changeRequestStateOf, readChangeRequestState } from './changeRequestState'

const ok = (status: unknown) => ({ kind: 'ok' as const, object: { status } })

describe('changeRequestStateOf', () => {
  it('is merged only on the provider’s word: merged true, or a merged_at', () => {
    expect(changeRequestStateOf(ok({ merged: true, state: 'closed' }))).toBe('merged')
    expect(changeRequestStateOf(ok({ merged_at: '2026-12-16T10:00:00Z', state: 'closed' }))).toBe('merged')
  })

  it('never infers a merge from a close', () => {
    expect(changeRequestStateOf(ok({ merged: false, state: 'closed' }))).toBe('closed')
    expect(changeRequestStateOf(ok({ state: 'closed' }))).toBe('closed')
    expect(changeRequestStateOf(ok({ merged_at: '', state: 'closed' }))).toBe('closed')
  })

  it('reads an open request, and anything else as unknown', () => {
    expect(changeRequestStateOf(ok({ state: 'open' }))).toBe('open')
    expect(changeRequestStateOf(ok({}))).toBe('unknown')
    expect(changeRequestStateOf({ kind: 'ok', object: {} })).toBe('unknown')
    expect(changeRequestStateOf({ kind: 'not-found' })).toBe('unknown')
    expect(changeRequestStateOf({ kind: 'forbidden' })).toBe('unknown')
    expect(changeRequestStateOf({ kind: 'error', status: 500 })).toBe('unknown')
  })
})

describe('readChangeRequestState', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('names the <publish>-pr PullRequest and reads it over /call with the caller’s token', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ status: { merged: true } }), { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    const state = await readChangeRequestState({ api: { SNOWPLOW_API_BASE_URL: 'http://sp.test' } } as never, { namespace: 'demo', publishName: 'publish-x' })
    expect(state).toBe('merged')
    const url = new URL((fetchMock.mock.calls[0] as unknown as [string])[0])
    expect(url.pathname).toBe('/call')
    expect(url.searchParams.get('resource')).toBe('pullrequests')
    expect(url.searchParams.get('apiVersion')).toBe('github.krateo.io/v2022-11-28')
    expect(url.searchParams.get('name')).toBe('publish-x-pr')
    expect(url.searchParams.get('namespace')).toBe('demo')
  })

  it('is unknown with no endpoint, and where there is no such object (another SCM)', async () => {
    expect(await readChangeRequestState(undefined, { namespace: 'demo', publishName: 'x' })).toBe('unknown')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 404 }))))
    expect(await readChangeRequestState({ api: { SNOWPLOW_API_BASE_URL: 'http://sp.test' } } as never, { namespace: 'demo', publishName: 'x' })).toBe('unknown')
  })

  it('truncates the name like the chart does', () => {
    expect(pullRequestName('a'.repeat(70)).length).toBeLessThanOrEqual(63)
    expect(pullRequestName('abc')).toBe('abc-pr')
  })
})
