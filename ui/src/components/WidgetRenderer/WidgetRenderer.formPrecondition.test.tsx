// @vitest-environment jsdom
/**
 * krateo-platformops/frontend#1438: what a Form SENDS belongs to what the person SAW.
 *
 * A refetch replaces `widgetData` without remounting the form (#33 keeps what was typed). The write used to be
 * resolved from the newest `widgetData` at submit time, so an edit form that carries the `resourceVersion` it read
 * (payloadToOverride) sent the NEWER one after a refetch: the API server accepted it and the other person's
 * change was overwritten. The tests drive a real Form through WidgetRenderer, with the same controllable
 * useWidgetQuery as the #33 tests, and read what handleAction was handed.
 */
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import { DrawerProvider } from '../../widgets/Drawer/DrawerContext'
import FormModule from '../../widgets/Form'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'
import { AgentDraftProvider } from '../Agentiko/agentDraft'

import WidgetRenderer from './WidgetRenderer'

const { handleActionMock } = vi.hoisted(() => ({ handleActionMock: vi.fn() }))

type MockQueryState = {
  data: Widget | undefined
  dataUpdatedAt: number
  isFetching: boolean
  isStale: boolean
}

/**
 * Controllable stand-in for useWidgetQuery: the test mutates the state via
 * `__setQueryState` and subscribed WidgetRenderers re-render through
 * useSyncExternalStore — the same notification shape react-query produces on a
 * background refetch (isFetching flip, then a NEW data object + fresh dataUpdatedAt).
 */
vi.mock('../../hooks/useWidgetQuery', async () => {
  const { useSyncExternalStore } = await import('react')
  let state: MockQueryState = { data: undefined, dataUpdatedAt: 0, isFetching: false, isStale: false }
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  return {
    __setQueryState: (partial: Partial<MockQueryState>) => {
      state = { ...state, ...partial }
      listeners.forEach((listener) => { listener() })
    },
    useWidgetQuery: () => {
      const snapshot = useSyncExternalStore(subscribe, () => state)
      return {
        isFetchingResourcesRefs: false,
        queryResult: {
          data: snapshot.data,
          dataUpdatedAt: snapshot.dataUpdatedAt,
          error: null,
          fetchNextPage: () => Promise.resolve(),
          hasNextPage: false,
          isFetching: snapshot.isFetching,
          isFetchingNextPage: false,
          isLoading: false,
          isPending: snapshot.data === undefined,
          isStale: snapshot.isStale,
          refetch: () => Promise.resolve(),
        },
        serverPagination: undefined,
        timedOut: false,
        widgetId: 'test-widget-id',
      }
    },
  }
})

// Live-refresh ON (the default deployment state that produced the bug).
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test', WIDGET_LIVE_REFRESH_ENABLED: true } },
    isLoading: false,
    refetch: () => Promise.resolve(),
  }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionMock, isActionLoading: false }),
}))

const setQueryState = async (partial: Partial<MockQueryState>) => {
  const module = await import('../../hooks/useWidgetQuery')
  const setter = (module as unknown as { __setQueryState: (partial: Partial<MockQueryState>) => void }).__setQueryState
  act(() => { setter(partial) })
}

registerWidget(FormModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=forms&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=test-form&namespace=test-ns'

/**
 * An EDIT form: one text field, and a save whose payload carries the object's `resourceVersion` (what a chart writes
 * with a payloadToOverride) and whose resource ref names the object. `version` stands for what the object was when
 * this answer was read; `name` is the field's starting value; every call returns FRESH identities, as a refetch does.
 */
const makeFormWidget = (opts: { disabled?: boolean; name?: string; secondary?: boolean; version?: string } = {}): Widget => {
  const { disabled, name = 'orders', secondary, version = '1' } = opts
  return {
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Form',
    metadata: { annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name: 'test-form', namespace: 'test-ns', resourceVersion: '1', uid: 'uid-form-1' },
    spec: {} as never,
    status: {
      actions: {},
      resourcesRefs: { items: [{ allowed: true, id: 'ref-1', path: `/call?resource=configmaps&name=values&rv=${version}`, payload: { kind: 'ConfigMap', note: `ref-${version}` }, verb: 'PATCH' }] },
      widgetData: {
        actions: { rest: [
          { id: 'submit-action', payloadToOverride: [{ name: 'metadata.resourceVersion', value: version }], resourceRefId: 'ref-1', type: 'rest' },
          ...(secondary ? [{ id: 'second-action', payloadToOverride: [{ name: 'metadata.resourceVersion', value: version }], resourceRefId: 'ref-1', type: 'rest' }] : []),
        ] },
        ...(disabled ? { submitDisabled: true } : {}),
        initialValues: { clusterName: name },
        schema: { properties: { clusterName: { type: 'string' } }, type: 'object' },
        ...(secondary ? { secondaryActions: [{ actionId: 'second-action', label: 'Second' }] } : {}),
        submitActionId: 'submit-action',
      },
    },
  } as unknown as Widget
}

// Inside the signed-in transport, as every widget in the shell is: live refresh (and with it the
// freshness badge) is a signed-in channel, and the context default is the anonymous transport.
const renderWidget = (ui?: React.ReactNode) => render(
  <WidgetTransportProvider value={signedInTransport}>
    <MemoryRouter>
      <App>
        {ui ?? <WidgetRenderer widgetEndpoint={ENDPOINT} />}
      </App>
    </MemoryRouter>
  </WidgetTransportProvider>
)

const getInput = (): HTMLInputElement => {
  const input = document.getElementById('clusterName')
  expect(input).toBeTruthy()
  return input as HTMLInputElement
}

/** What the last save was handed: the action, the resource refs, the values. */
type Sent = { action: { payloadToOverride?: Array<{ name: string; value: string }> }; refs: { items: Array<{ payload?: { note?: string } }> }; values: Record<string, unknown> }
const sentAt = (call: number): Sent => {
  const args = handleActionMock.mock.calls[call] as unknown[]
  return { action: args[0] as Sent['action'], refs: args[1] as Sent['refs'], values: args[2] as Sent['values'] }
}
const versionSent = (call: number) => sentAt(call).action.payloadToOverride?.[0].value
const submit = async (calls: number) => {
  fireEvent.submit(document.querySelector('form')!)
  await waitFor(() => { expect(handleActionMock).toHaveBeenCalledTimes(calls) })
}
const simulateRefetch = async (nextWidget: Widget) => {
  await setQueryState({ isFetching: true, isStale: true })
  await setQueryState({ data: nextWidget, dataUpdatedAt: Date.now(), isFetching: false, isStale: false })
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(async () => {
  handleActionMock.mockReset()
  await setQueryState({ data: undefined, dataUpdatedAt: 0, isFetching: false, isStale: false })
})
afterEach(() => { document.body.innerHTML = '' })

const inDrawer = (ui: React.ReactNode) => <DrawerProvider close={() => undefined} footerSlot={document.body.appendChild(document.createElement('div'))} setDrawerData={() => undefined}>{ui}</DrawerProvider>
const variants: Array<[string, (node: React.ReactNode) => React.ReactNode]> = [['a form on a page', (node) => node], ['a form in a drawer (a row\'s edit form is one)', inDrawer]]

describe.each(variants)('what a save sends belongs to what the person saw: %s', (_label, wrap) => {
  const open = async (widget = makeFormWidget()) => {
    await setQueryState({ data: widget, dataUpdatedAt: Date.now() })
    return renderWidget(wrap(<WidgetRenderer widgetEndpoint={ENDPOINT} />))
  }

  it('an EDITED form, then a refetch with a newer resourceVersion: the save sends the one from when the form was opened', async () => {
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await simulateRefetch(makeFormWidget({ version: '2' }))
    expect(getInput().value).toBe('mine')
    await submit(1)
    expect(versionSent(0)).toBe('1')
    expect(sentAt(0).refs.items[0].payload?.note).toBe('ref-1')
    expect(sentAt(0).values.clusterName).toBe('mine')
  })

  it('a refused save keeps everything typed, and after another refetch the second save is refused again, not overwriting', async () => {
    handleActionMock.mockImplementation((...args: unknown[]) => {
      (args[10] as ((failure: unknown) => void) | undefined)?.({ kind: 'other' })
      return Promise.resolve()
    })
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await submit(1)
    expect(getInput().value).toBe('mine')
    await simulateRefetch(makeFormWidget({ name: 'theirs', version: '2' }))
    expect(getInput().value).toBe('mine')
    await submit(2)
    expect(versionSent(1)).toBe('1')
    expect(getInput().value).toBe('mine')
    await simulateRefetch(makeFormWidget({ name: 'theirs again', version: '3' }))
    await submit(3)
    expect(versionSent(2)).toBe('1')
  })

  it('an UNTOUCHED form follows the refetch: its values and what it sends move together', async () => {
    await open(makeFormWidget({ name: 'orders', version: '1' }))
    await simulateRefetch(makeFormWidget({ name: 'orders v2', version: '2' }))
    expect(getInput().value).toBe('orders v2')
    await submit(1)
    expect(versionSent(0)).toBe('2')
    expect(sentAt(0).refs.items[0].payload?.note).toBe('ref-2')
  })

  it('after a SUCCESSFUL save the form starts again from the newest data: the next save sends the new version', async () => {
    handleActionMock.mockImplementation((...args: unknown[]) => {
      (args[12] as (() => void) | undefined)?.()
      return Promise.resolve()
    })
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await submit(1)
    expect(versionSent(0)).toBe('1')
    await simulateRefetch(makeFormWidget({ name: 'mine', version: '2' }))
    expect(getInput().value).toBe('mine')
    await submit(2)
    expect(versionSent(1)).toBe('2')
  })

  it('after an ACCEPTED save, the next answer with another person\'s change is shown, and the next save sends its version', async () => {
    handleActionMock.mockImplementation((...args: unknown[]) => {
      (args[12] as (() => void) | undefined)?.()
      return Promise.resolve()
    })
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await submit(1)
    await simulateRefetch(makeFormWidget({ name: 'theirs', version: '2' }))
    expect(getInput().value).toBe('theirs')
    await submit(2)
    expect(versionSent(1)).toBe('2')
    await simulateRefetch(makeFormWidget({ name: 'theirs later', version: '3' }))
    expect(getInput().value).toBe('theirs later')
  })

  it('after an ACCEPTED save, typing before the next answer arrives keeps what was typed and the old version', async () => {
    handleActionMock.mockImplementation((...args: unknown[]) => {
      (args[12] as (() => void) | undefined)?.()
      return Promise.resolve()
    })
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await submit(1)
    fireEvent.change(getInput(), { target: { value: 'mine again' } })
    await simulateRefetch(makeFormWidget({ name: 'theirs', version: '2' }))
    expect(getInput().value).toBe('mine again')
    await submit(2)
    expect(versionSent(1)).toBe('1')
  })

  it('permissions and the disabled state follow the NEWEST data even in an edited form', async () => {
    await open(makeFormWidget({ version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await simulateRefetch(makeFormWidget({ disabled: true, version: '2' }))
    const button = document.querySelector('button[type="submit"]')
    expect((button as HTMLButtonElement | null)?.disabled).toBe(true)
  })

  // A drawer's footer (DrawerFooter) draws no secondary buttons today (krateo-platformops/frontend#1439), so there is nothing to click: this one runs on a page only. Enable it for the drawer once #1439 is on main.
  it.runIf(_label.startsWith('a form on a page'))('a secondary action with its own payload sends the version from when the form was opened too', async () => {
    await open(makeFormWidget({ secondary: true, version: '1' }))
    fireEvent.change(getInput(), { target: { value: 'mine' } })
    await simulateRefetch(makeFormWidget({ secondary: true, version: '2' }))
    fireEvent.click(await waitFor(() => {
      const found = Array.from(document.querySelectorAll('button')).find((each) => each.textContent === 'Second')
      expect(found).toBeTruthy()
      return found!
    }))
    await waitFor(() => { expect(handleActionMock).toHaveBeenCalledTimes(1) })
    expect(versionSent(0)).toBe('1')
  })
})

describe('a form without any refetch, and a draft from Agentiko', () => {
  it('a form that is never refetched sends what it opened with', async () => {
    await setQueryState({ data: makeFormWidget({ version: '7' }), dataUpdatedAt: Date.now() })
    renderWidget()
    fireEvent.change(getInput(), { target: { value: 'x' } })
    await submit(1)
    expect(versionSent(0)).toBe('7')
  })

  it('after an ACCEPTED save a drafted form starts again: the next answer is shown and its version is sent', async () => {
    handleActionMock.mockImplementation((...args: unknown[]) => {
      (args[12] as (() => void) | undefined)?.()
      return Promise.resolve()
    })
    await setQueryState({ data: makeFormWidget({ version: '1' }), dataUpdatedAt: Date.now() })
    renderWidget(
      <AgentDraftProvider value={{ draft: { clusterName: 'drafted' }, nonce: 1 }}>
        <WidgetRenderer widgetEndpoint={ENDPOINT} />
      </AgentDraftProvider>,
    )
    await waitFor(() => { expect(getInput().value).toBe('drafted') })
    await submit(1)
    expect(versionSent(0)).toBe('1')
    await simulateRefetch(makeFormWidget({ name: 'theirs', version: '2' }))
    expect(getInput().value).toBe('theirs')
    await submit(2)
    expect(versionSent(1)).toBe('2')
  })

  it('a form an Agentiko draft has filled counts as edited: a refetch does not move what it sends', async () => {
    await setQueryState({ data: makeFormWidget({ version: '1' }), dataUpdatedAt: Date.now() })
    renderWidget(
      <AgentDraftProvider value={{ draft: { clusterName: 'drafted' }, nonce: 1 }}>
        <WidgetRenderer widgetEndpoint={ENDPOINT} />
      </AgentDraftProvider>,
    )
    await waitFor(() => { expect(getInput().value).toBe('drafted') })
    await simulateRefetch(makeFormWidget({ version: '2' }))
    expect(getInput().value).toBe('drafted')
    await submit(1)
    expect(versionSent(0)).toBe('1')
  })
})
