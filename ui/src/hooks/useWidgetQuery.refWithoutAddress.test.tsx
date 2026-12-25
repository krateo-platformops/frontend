// @vitest-environment jsdom
/**
 * A page part whose answer lists a child with no address must not take the page down.
 *
 * Seen: the create page of a blueprint that is not installed, and "Edit values" after the person's access ended. Snowplow
 * leaves such a ref without a `path`; the container's own read listed the paths of its children, one of them `undefined`,
 * and the first thing done with it (`indexOf`) threw: "Cannot read properties of undefined (reading 'indexOf')", the whole
 * page gone. The child with no address is the renderer's to answer (WidgetRenderer says it could not be loaded); the read
 * of its container goes on.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageDefaultsProvider } from '../context/PageDefaultsContext'

import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const FLEX = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page&namespace=ns'
const ref = (id: string, path?: string) => ({ allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id, name: id, namespace: 'ns', resource: 'panels', verb: 'GET', ...(path ? { path } : {}) })
const flex = { kind: 'Flex', metadata: { name: 'page' }, status: { resourcesRefs: { items: [ref('ok', '/call?resource=panels&apiVersion=widgets.templates.krateo.io/v1beta1&name=ok&namespace=ns'), ref('gone')] }, widgetData: { items: [{ resourceRefId: 'ok' }, { resourceRefId: 'gone' }] } } }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(flex), { headers: { 'Content-Type': 'application/json' }, status: 200 }))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/page']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PageDefaultsProvider>{children}</PageDefaultsProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

describe('a container that lists a child with no address', () => {
  it('is read and answers, the child with no address does not throw', async () => {
    const hook = renderHook(() => useWidgetQuery(FLEX), { wrapper })
    await waitFor(() => { expect(hook.result.current.queryResult.isSuccess).toBe(true) })
    expect(hook.result.current.queryResult.data?.kind).toBe('Flex')
  })
})
