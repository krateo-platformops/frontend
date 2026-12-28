// @vitest-environment jsdom
/**
 * A window whose content has no address says so instead of failing.
 *
 * A ref snowplow leaves without a path reaches WidgetRenderer as `undefined` (seen: "Edit values" on a composition page
 * that stayed open after the person's access to it ended: "Cannot read properties of undefined (reading 'indexOf')"
 * and the page was gone). One such ref must never take the page down: the part says it could not be loaded, and nothing
 * is read.
 */
import { render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from './WidgetRenderer'

const reads = vi.fn()

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (...args: unknown[]) => {
    reads(...args)
    return { isFetchingResourcesRefs: false, queryResult: { isPending: true }, serverPagination: undefined, timedOut: false, widgetId: 'x' }
  },
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

const draw = (props: Record<string, unknown>) => render(
  <MemoryRouter><App><WidgetRenderer {...({ widgetEndpoint: undefined, ...props } as unknown as Parameters<typeof WidgetRenderer>[0])} /></App></MemoryRouter>,
)

describe('WidgetRenderer: a ref without an address', () => {
  it('says the part cannot be shown, in plain words, and reads nothing', () => {
    reads.mockClear()
    const { getByTestId } = draw({})
    const text = getByTestId('part-without-address').textContent
    expect(text).toContain('This part of the page can’t be shown')
    expect(text).toContain('The rest of the page works. If this stays after a reload, tell an administrator.')
    expect(text).not.toMatch(/rendering|widget|resourceRefId|elemento elemento/i)
    expect(reads).not.toHaveBeenCalled()
  })

  it('in a drawer or window (alone) it says only what to do', () => {
    const text = draw({ alone: true }).getByTestId('part-without-address').textContent
    expect(text).toContain('This part of the page can’t be shown')
    expect(text).toContain('If this stays after a reload, tell an administrator.')
    expect(text).not.toContain('The rest of the page works')
  })

  it('an empty address is the same', () => {
    reads.mockClear()
    const { getByTestId } = draw({ widgetEndpoint: '' })
    expect(getByTestId('part-without-address')).toBeTruthy()
    expect(reads).not.toHaveBeenCalled()
  })

  it('draws nothing in a slot that is invisible or optional', () => {
    expect(draw({ invisible: true }).container.textContent).toBe('')
    expect(draw({ optional: true }).container.textContent).toBe('')
  })

  it('CONTROL: a ref with an address still reads', () => {
    reads.mockClear()
    draw({ widgetEndpoint: '/call?resource=tables&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=x&namespace=y' })
    expect(reads).toHaveBeenCalled()
  })
})

describe('WidgetRenderer: what a ref without an address tells the container that asked (hideWhenEmpty)', () => {
  it('a part that must be drawn says it is shown: it draws the line that says it cannot be shown, so the container stays', () => {
    const told = vi.fn()
    draw({ onState: told })
    expect(told).toHaveBeenLastCalledWith('shown')
  })

  it.each([['optional'], ['invisible']])('a %s slot without an address draws nothing and says it is empty, so the container may hide', (flag) => {
    const told = vi.fn()
    const { container, queryByTestId } = draw({ [flag]: true, onState: told })
    expect(queryByTestId('part-without-address')).toBeNull()
    expect(container.textContent).toBe('')
    expect(told).toHaveBeenLastCalledWith('empty')
  })
})
