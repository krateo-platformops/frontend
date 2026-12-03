// @vitest-environment jsdom
/**
 * A Layout's effects (the tenant Theme) may be absent: an absent Theme is "no overrides", not a
 * failure, so it must not turn the page status Agentiko reads into `error`. Only the effects'
 * 404 is excused; any other failure, and a 404 on an ordinary widget, still is an error.
 */
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { useAgentikoContext } from './useAgentikoContext'

const clients: QueryClient[] = []
afterEach(() => { clients.splice(0).forEach((client) => client.clear()) })

const failure = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status })

/** Mount an observer (so the query is `active`, as a rendered widget's is) and let it settle. */
const mount = async (qc: QueryClient, endpoint: string, outcome: { error?: Error; data?: unknown }, optional?: boolean) => {
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- a fixture, not a widget query
  const observer = new QueryObserver(qc, {
    meta: optional ? { optional: true } : undefined,
    queryFn: () => (outcome.error ? Promise.reject(outcome.error) : Promise.resolve(outcome.data)),
    queryKey: ['widgets', endpoint],
    retry: false,
  })
  observer.subscribe(() => undefined)
  await observer.refetch().catch(() => undefined)
}

const collectWith = async (setup: (qc: QueryClient) => Promise<void>) => {
  const qc = new QueryClient()
  clients.push(qc)
  await setup(qc)
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const { result } = renderHook(() => useAgentikoContext(), { wrapper })
  return result.current.collect()
}

const page = { kind: 'Panel', metadata: { name: 'p' }, status: { widgetData: { title: 'Dashboard' } } }
const theme = { kind: 'Theme', metadata: { name: 'app-theme' }, status: { widgetData: {} } }
const THEME = '/call?resource=themes&name=app-theme'

describe('page status and an optional (effects) widget', () => {
  it('an effect that answers 404 is absent: page status is not error', async () => {
    const env = await collectWith(async (qc) => {
      await mount(qc, '/call?resource=panels&name=p', { data: page })
      await mount(qc, THEME, { error: failure(404) }, true)
    })
    expect(env.pageStatus).toBe('ready')
    expect(env.widgets.find((widget) => widget.endpoint === THEME)?.error).toBeUndefined()
  })

  it.each([403, 500])('an effect that answers %i is still an error', async (status) => {
    const env = await collectWith(async (qc) => {
      await mount(qc, '/call?resource=panels&name=p', { data: page })
      await mount(qc, THEME, { error: failure(status) }, true)
    })
    expect(env.pageStatus).toBe('error')
  })

  it('a 404 on a widget that is not an effect is still an error', async () => {
    const env = await collectWith(async (qc) => {
      await mount(qc, '/call?resource=panels&name=p', { error: failure(404) })
    })
    expect(env.pageStatus).toBe('error')
  })

  it('a present Theme still counts as a ready widget', async () => {
    const env = await collectWith(async (qc) => {
      await mount(qc, '/call?resource=panels&name=p', { data: page })
      await mount(qc, THEME, { data: theme }, true)
    })
    expect(env.pageStatus).toBe('ready')
    expect(env.widgets.find((widget) => widget.endpoint === THEME)?.kind).toBe('Theme')
  })
})
