// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- a navigate action's `${valueKey}` path is the subject under test */
/** A step-up that was waiting on a Table row reopens on the LIVE row found by digest, or not at all. */
import { cleanup, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getStepUpNotice } from '../../stepup/stepUpNotice'
import { clearResume, requestResume, rowDigestOf } from '../../stepup/stepUpPending'

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))

const navigateSpy = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigateSpy,
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

const actions = {
  navigate: [{ id: 'open-logs', path: '/compositions/${ns}/${name}/logs', type: 'navigate' }],
  rest: [{ id: 'restart', resourceRefId: 'restart-ref', type: 'rest' }],
}

const rowActions = [
  { actionId: 'open-logs', icon: 'fa-file-lines', label: 'Logs' },
  { actionId: 'restart', danger: true, label: 'Restart' },
]

const dataSource = [
  [
    { kind: 'jsonSchemaType', stringValue: 'alpha', type: 'string', valueKey: 'name' },
    { kind: 'jsonSchemaType', stringValue: 'team-a', type: 'string', valueKey: 'ns' },
    { kind: 'jsonSchemaType', numberValue: 3, type: 'number', valueKey: 'replicas' },
    { color: 'green', kind: 'tag', stringValue: 'Ready', valueKey: 'status' },
  ],
  [
    { kind: 'jsonSchemaType', stringValue: 'beta', type: 'string', valueKey: 'name' },
    { kind: 'jsonSchemaType', stringValue: 'team-b', type: 'string', valueKey: 'ns' },
    { kind: 'jsonSchemaType', numberValue: 1, type: 'number', valueKey: 'replicas' },
    { color: 'red', kind: 'tag', stringValue: 'Failed', valueKey: 'status' },
  ],
]

const widget = { kind: 'Table', metadata: { name: 'requests', namespace: 'krateo-system' } } as never
const renderIt = (source: typeof dataSource) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='resume'
        widget={widget}
        widgetData={{ actions, allowedResources: [], columns: [], dataSource: source, rowActions } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
  clearResume()
  handleActionSpy.mockClear()
})

describe('Table: reopening a gated row action after the step-up', () => {
  it('fires the action with the LIVE values of the row whose digest matches', async () => {
    const rowDigest = await rowDigestOf({ name: 'beta', ns: 'team-b', replicas: 1, status: 'Failed' })
    requestResume({ acr: 'gold', action: { actionId: 'restart', rowDigest, widget: 'Table:krateo-system/requests' } })
    renderIt(dataSource)
    await waitFor(() => { expect(handleActionSpy).toHaveBeenCalledTimes(1) })
    const [action, , row, , , , , , , , , stepUpAcr] = handleActionSpy.mock.calls[0] as unknown[]
    expect(action).toMatchObject({ id: 'restart' })
    expect(row).toMatchObject({ name: 'beta', ns: 'team-b' })
    expect(stepUpAcr).toBe('gold')
  })

  it('a row that changed meanwhile reopens nothing and says "Verification not used"', async () => {
    const rowDigest = await rowDigestOf({ name: 'beta', ns: 'team-b', replicas: 2, status: 'Failed' })
    requestResume({ acr: 'gold', action: { actionId: 'restart', rowDigest, widget: 'Table:krateo-system/requests' } })
    renderIt(dataSource)
    await waitFor(() => { expect(getStepUpNotice()?.kind).toBe('not-used') })
    expect(handleActionSpy).not.toHaveBeenCalled()
  })
})
