// @vitest-environment jsdom
/**
 * The note counts the REAL reads of widgets: the same query client, the real widget read, only `fetch` is held back. While one is in flight the
 * page is still loading and nothing is said.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useWidgetQuery } from '../../hooks/useWidgetQuery'
import { clearResume, requestResume } from '../../stepup/stepUpPending'

import VerifiedNote from './VerifiedNote'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const PAGE = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page&namespace=krateo-system'
const Reader = () => {
  useWidgetQuery(PAGE)
  return null
}

let answer: () => void = () => undefined
const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
  answer = () => { resolve(new Response(JSON.stringify({ kind: 'Flex', metadata: { name: 'page' }, status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })) }
}))

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  clearResume()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

it('says nothing while a widget is being read, and speaks once it is there', async () => {
  requestResume({ acr: 'gold', action: { actionId: 'stop', widget: 'Table:krateo-system/who' } })
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Reader />
        <VerifiedNote />
      </QueryClientProvider>
    </MemoryRouter>
  )
  await pass(5000)
  expect(fetchMock).toHaveBeenCalled()
  expect(screen.queryByRole('status')).toBeNull()
  answer()
  await pass(2000)
  expect(screen.getByRole('status').textContent).toContain('You’re verified. Nothing was sent yet: press the button again.')
})
