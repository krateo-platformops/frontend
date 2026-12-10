// @vitest-environment jsdom
/**
 * A container that draws a child from a resourcesRefs item hands it the item's `extras` (next to its
 * `path`): the same widget repeated per item sees its own, a ref without extras is unchanged, and the
 * extras an enclosing subtree gave are still there under the item's.
 */
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NO_SCOPE_EXTRAS, useScopeExtras, WidgetExtrasProvider } from '../../context/WidgetExtrasContext'
import type { ResourcesRefs } from '../../types/Widget'

import RefChild from './RefChild'

const seen: Array<{ endpoint: string; scope: Readonly<Record<string, unknown>> }> = []

// The read is not the subject: what the widget would be read with is the extras in scope when it asks.
vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string) => {
    seen.push({ endpoint, scope: useScopeExtras() })
    return { isFetchingResourcesRefs: false, queryResult: { data: undefined, error: null, isLoading: true, isPending: true }, timedOut: false, widgetId: endpoint }
  },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

afterEach(() => { seen.length = 0 })

const PATH = '/call?resource=panels&name=currency-tile&namespace=ns'
const ref = (id: string, extras?: Record<string, string>) => ({ allowed: true, id, path: PATH, payload: {}, verb: 'GET' as const, ...(extras ? { extras } : {}) })
const refs = (...items: ReturnType<typeof ref>[]) => ({ items }) as ResourcesRefs

const draw = (resourcesRefs: ResourcesRefs, ids: string[], outer?: Record<string, unknown>) => render(
  <MemoryRouter>
    <WidgetExtrasProvider extras={outer}>
      {ids.map((id) => <RefChild key={id} resourceRefId={id} resourcesRefs={resourcesRefs} />)}
    </WidgetExtrasProvider>
  </MemoryRouter>,
)

describe('RefChild hands the child its item\'s extras', () => {
  it('the same path repeated: each child is read with its own item\'s extras', () => {
    draw(refs(ref('tile-eur', { currency: 'EUR' }), ref('tile-usd', { currency: 'USD' })), ['tile-eur', 'tile-usd'])
    expect(seen.map((entry) => entry.scope)).toEqual([{ currency: 'EUR' }, { currency: 'USD' }])
    expect(new Set(seen.map((entry) => entry.endpoint)).size).toBe(1)
  })

  it('a ref without extras is unchanged: nothing in scope', () => {
    draw(refs(ref('tile')), ['tile'])
    expect(seen[0].scope).toBe(NO_SCOPE_EXTRAS)
  })

  it('an item\'s extras sit over the enclosing subtree\'s', () => {
    draw(refs(ref('tile', { currency: 'EUR' })), ['tile'], { currency: 'outer', month: '2026-12' })
    expect(seen[0].scope).toEqual({ currency: 'EUR', month: '2026-12' })
  })
})
