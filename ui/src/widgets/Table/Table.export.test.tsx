// @vitest-environment jsdom
/**
 * The Table's export control: when it appears, and what it says about each outcome.
 *
 * Two of the three formats cannot be exercised against a live snowplow until 1.12.62 is tagged, so
 * the outcomes are driven here through a stubbed fetch against the contract snowplow confirmed for
 * #980. If that contract moves, these are what fail.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'tok' }))

import Table from './Table'
import type { TableWidgetData } from './Table'

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })

const widgetData = (columns: unknown, exportable?: boolean, withRowActions = false) => ({
  columns,
  ...(withRowActions ? { actions: { navigate: [{ id: 'open', path: '/open', type: 'navigate' }] }, rowActions: [{ actionId: 'open', label: 'Open' }] } : {}),
  ...(exportable === undefined ? {} : { exportable }),
  // One cell per column: a row shorter than `columns` makes antd's renderer read an undefined
  // cell, which the widget reports as "Table rendering error" and is a fixture bug, not a case.
  dataSource: [[cell('name', 'alpha'), cell('phase', 'Running')]],
} as unknown as TableWidgetData)

const TWO_COLUMNS = [{ title: 'Name', valueKey: 'name' }, { title: 'Phase', valueKey: 'phase' }]

/**
 * What the hook returns: the URL with every param EXCEPT extras, and the widget's extras
 * separately — because POST /export takes extras in the body.
 */
const exportRequestFor = (query: string) => ({ extras: '{"q":"nginx"}', url: `http://sp/export?resource=tables&${query}` })

let requested: string[] = []
let requestedInit: { method?: string; body: string }[] = []
let clicks: { download: string }[] = []

const stubFetch = (reply: { status?: number; body?: BodyInit; headers?: Record<string, string> }) => {
  // `reply` is what the stub ANSWERS with; `requestInit` is what the caller SENT. Naming both
  // `init` shadowed the first with the second, so every response silently became a plain 200 with
  // the request's own body — the truncation header and the 422 were never applied, and two tests
  // failed looking for notifications the stub had stopped making possible.
  vi.stubGlobal('fetch', (url: string, requestInit?: RequestInit) => {
    requested.push(url)
    if (requestInit) { requestedInit.push({ body: typeof requestInit.body === 'string' ? requestInit.body : '', method: requestInit.method }) }
    return Promise.resolve(new Response(reply.body ?? 'a\n1\n', { headers: reply.headers, status: reply.status ?? 200 }))
  })
}

const renderTable = (options: { columns?: unknown; exportable?: boolean; withRowActions?: boolean; withUrl?: boolean } = {}) => {
  const { columns = TWO_COLUMNS, exportable, withRowActions, withUrl = true } = options
  return render(
    <MemoryRouter>
      <App>
        <Table exportRequestFor={withUrl ? exportRequestFor : undefined} resourcesRefs={{ items: [] }} uid='t1' widgetData={widgetData(columns, exportable, withRowActions)} />
      </App>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  requested = []
  requestedInit = []
  clicks = []
  // Capture the download instead of letting jsdom navigate.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function captureDownload(this: HTMLAnchorElement) {
    clicks.push({ download: this.download })
  })
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
})
// NOT vi.unstubAllGlobals(): the ResizeObserver/matchMedia stubs above are module-level, and
// clearing them left every test after the first dying on `window.matchMedia is not a function`.
//
// The notices come from `App.useApp()`, so they live in the rendered <App> and go with cleanup(): a
// static `notification` would render into a document.body portal that cleanup() does not own.
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  // Then give React's scheduler ONE macrotask to drain before vitest tears the environment down.
  //
  // Waiting for the button to leave its loading state (waitForIdle) covers the export's own state
  // update, and every test that starts one does that. It does not cover what antd queues on the
  // way out: the Dropdown's close animation and the notification teardown both schedule React
  // work, which then runs via `performWorkUntilDeadline` in a world where `window` is gone:
  //
  //   ReferenceError: window is not defined — at performWorkOnRootViaSchedulerTask
  //
  // Every test passed and the run still failed on that unhandled error, which is correct: a file
  // that leaves work queued at teardown is not finished. A macrotask here is the cheapest way to
  // let it finish inside the environment that owns it.
  await new Promise((resolve) => { setTimeout(resolve, 0) })
})

const openMenuAndPick = async (label: string) => {
  fireEvent.click(screen.getByLabelText('Export'))
  await waitFor(() => expect(screen.getByText(label)).toBeTruthy())
  fireEvent.click(screen.getByText(label))
}

/**
 * Wait for the export to FINISH, not just for its visible result.
 *
 * The control clears its loading state in a `finally` after the await. A test that asserted the
 * download and ended left that state update to land after jsdom was torn down, and React's
 * scheduler flushed it into a world with no `window`:
 *
 *   ReferenceError: window is not defined — at performWorkUntilDeadline
 *
 * Every test passed; the run still failed on the unhandled error, which is the correct outcome —
 * a test that leaves work running is not a passing test. So each one waits for the button to stop
 * loading before it ends.
 */
const waitForIdle = () => waitFor(() => expect(screen.getByLabelText('Export').className).not.toContain('ant-btn-loading'))

describe('when the control appears at all', () => {
  it('is ABSENT when the widget was given no export URL — nothing to export from', () => {
    renderTable({ withUrl: false })
    expect(screen.queryByLabelText('Export')).toBeNull()
  })

  it('is ABSENT when no column names a cell, so an existing table is untouched', () => {
    renderTable({ columns: [{ title: 'Decorative' }] })
    expect(screen.queryByLabelText('Export')).toBeNull()
  })

  it('is PRESENT when there is both a URL and an exportable column', () => {
    renderTable()
    expect(screen.getByLabelText('Export')).toBeTruthy()
  })

  it('is ABSENT when exportable is false, even with a URL and exportable columns', () => {
    renderTable({ exportable: false })
    expect(screen.queryByLabelText('Export')).toBeNull()
  })

  it('is PRESENT when exportable is true', () => {
    renderTable({ exportable: true })
    expect(screen.getByLabelText('Export')).toBeTruthy()
  })
})

describe('what it asks snowplow for', () => {
  it('sends fields and one header per field, and downloads the file', async () => {
    stubFetch({})
    renderTable()
    await openMenuAndPick('CSV')
    await waitFor(() => expect(requested).toHaveLength(1))
    const params = new URLSearchParams(requested[0].split('?')[1])
    expect(params.get('format')).toBe('csv')
    expect(params.get('fields')).toBe('name,phase')
    expect(params.getAll('header')).toEqual(['Name', 'Phase'])
    // extras is NOT on the URL any more — it travels in the POST body, which is what removes
    // the URL-length ceiling a large filter would hit.
    expect(params.get('extras')).toBeNull()
    expect(requestedInit[0]?.method).toBe('POST')
    expect(JSON.parse(requestedInit[0].body)).toEqual({ extras: { export: 'true', q: 'nginx' } })
    await waitFor(() => expect(clicks).toEqual([{ download: 'export.csv' }]))
    await waitForIdle()
  })

  it('asks for pdf when pdf is picked', async () => {
    stubFetch({})
    renderTable()
    await openMenuAndPick('PDF')
    await waitFor(() => expect(requested).toHaveLength(1))
    expect(new URLSearchParams(requested[0].split('?')[1]).get('format')).toBe('pdf')
    await waitForIdle()
  })
})

describe('the outcomes a person has to be told about', () => {
  it('warns that a TRUNCATED csv is incomplete, while still delivering the file', async () => {
    stubFetch({ headers: { 'x-export-truncated': 'true' } })
    renderTable()
    await openMenuAndPick('CSV')
    await waitFor(() => expect(screen.getByText('CSV export is incomplete')).toBeTruthy())
    expect(screen.getByText(/first 50,000 rows/)).toBeTruthy()
    // Partial is not failed: the file is valid and still handed over.
    expect(clicks).toEqual([{ download: 'export.csv' }])
    await waitForIdle()
  })

  it('shows pdf\'s 422 at the row bound as an error, with no download', async () => {
    stubFetch({ body: JSON.stringify({ message: 'export exceeds the 50000 row bound for pdf' }), status: 422 })
    renderTable()
    await openMenuAndPick('PDF')
    await waitFor(() => expect(screen.getByText('PDF export failed')).toBeTruthy())
    expect(screen.getByText('export exceeds the 50000 row bound for pdf')).toBeTruthy()
    expect(clicks).toEqual([])
    await waitForIdle()
  })

  it('says nothing and downloads quietly when the export is complete', async () => {
    stubFetch({})
    renderTable()
    await openMenuAndPick('CSV')
    await waitFor(() => expect(clicks).toHaveLength(1))
    expect(screen.queryByText(/export is incomplete/)).toBeNull()
    expect(screen.queryByText(/export failed/)).toBeNull()
    await waitForIdle()
  })
})

describe('Table export control — placement', () => {
  it('sits in the LAST column\'s header cell, not on a line of its own above the table', () => {
    const { container } = renderTable()
    const button = screen.getByRole('button', { name: /export/i })
    const headerCells = [...container.querySelectorAll('thead th')]
    expect(headerCells[headerCells.length - 1].contains(button)).toBe(true)
    expect(headerCells[0].contains(button)).toBe(false)
    // Nothing is drawn before the table: it is the first thing in the widget.
    expect(container.querySelector('.ant-table-wrapper')?.previousElementSibling).toBeNull()
  })

  it('with a rowActions column, sits in THAT column\'s header, above the row controls', () => {
    const { container } = renderTable({ withRowActions: true })
    const button = screen.getByRole('button', { name: /export/i })
    const headerCells = [...container.querySelectorAll('thead th')]
    expect(headerCells[headerCells.length - 1].contains(button)).toBe(true)
    expect(headerCells[headerCells.length - 2].contains(button)).toBe(false)
    expect(container.querySelectorAll('thead button')).toHaveLength(1)
  })

  it('with no column to export, or exportable false, the header carries no control', () => {
    const { container } = renderTable({ exportable: false })
    expect(container.querySelector('thead button')).toBeNull()
  })

  it('pressing it does not sort the column it sits in', () => {
    const { container } = renderTable()
    const lastHeader = [...container.querySelectorAll('thead th')].pop()!
    fireEvent.click(screen.getByRole('button', { name: /export/i }))
    expect(lastHeader.getAttribute('aria-sort')).not.toBe('ascending')
  })
})

describe('Table export control — keyboard', () => {
  const menus = () => document.querySelectorAll('.ant-dropdown:not(.ant-dropdown-hidden)')

  it.each([['the last column’s header', false], ['the row actions’ header', true]])('Escape closes the menu and the focus is back on the button (in %s)', async (_, withRowActions) => {
    renderTable({ withRowActions })
    const button = screen.getByRole('button', { name: 'Export' })
    button.focus()
    fireEvent.click(button)
    await screen.findByText('CSV')
    expect(menus()).toHaveLength(1)
    // Pressed where the focus is: inside the header cell, which keeps its key presses from the column's sort.
    fireEvent.keyDown(button, { key: 'Escape', keyCode: 27 })
    await waitFor(() => { expect(menus()).toHaveLength(0) })
    expect(document.activeElement).toBe(button)
  })

  it('a chosen format leaves the focus on the button, not on the page', async () => {
    stubFetch({})
    renderTable()
    await openMenuAndPick('CSV')
    expect(document.activeElement).toBe(screen.getByLabelText('Export'))
    await waitForIdle()
  })
})

describe('Table export control — name', () => {
  it('the icon has an accessible name in words and a tooltip with the same text, and the menu names the formats', async () => {
    renderTable()
    const button = screen.getByRole('button', { name: 'Export' })
    fireEvent.mouseEnter(button)
    expect((await screen.findAllByText('Export')).length).toBeGreaterThan(0)
    fireEvent.click(button)
    const labels = await Promise.all(['CSV', 'JSON', 'PDF'].map((format) => screen.findByText(format)))
    expect(labels).toHaveLength(3)
  })
})

describe('steps that did not all succeed (X-Snowplow-Stage-Outcomes)', () => {
  const outcomes = (reason: string) => ({ 'X-Snowplow-Stage-Outcomes': JSON.stringify([{ name: 'last-login', ok: false, reason }]) })

  it('a failed step asks before anything is saved; Cancel is the default and saves nothing', async () => {
    stubFetch({ headers: outcomes('Error') })
    renderTable()
    await openMenuAndPick('CSV')
    expect(await screen.findByRole('dialog', { name: 'Export an incomplete file?' })).toBeTruthy()
    expect(screen.getByText('Part of the data could not be read, so the file may be incomplete.')).toBeTruthy()
    expect(document.activeElement?.textContent).toBe('Cancel')
    expect(clicks).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitForIdle()
    expect(clicks).toEqual([])
    expect(requested).toHaveLength(1)
  })

  it('Export anyway saves the file that was already fetched: no second request', async () => {
    stubFetch({ headers: outcomes('Timeout') })
    renderTable()
    await openMenuAndPick('CSV')
    fireEvent.click(await screen.findByRole('button', { name: 'Export anyway' }))
    await waitFor(() => expect(clicks).toEqual([{ download: 'export.csv' }]))
    await waitForIdle()
    expect(requested).toHaveLength(1)
  })

  it('a step the person may not read saves the file and says it may be incomplete, without asking', async () => {
    stubFetch({ headers: outcomes('Forbidden') })
    renderTable()
    await openMenuAndPick('CSV')
    await waitFor(() => expect(clicks).toEqual([{ download: 'export.csv' }]))
    expect(await screen.findByText('The file may be incomplete: you may not read part of the data.')).toBeTruthy()
    expect(screen.queryByText('Export an incomplete file?')).toBeNull()
    await waitForIdle()
  })

  it('a file that is both not fully readable and cut at the row bound says both, in one notice', async () => {
    stubFetch({ headers: { ...outcomes('Forbidden'), 'x-export-truncated': 'true' } })
    renderTable()
    await openMenuAndPick('CSV')
    expect(await screen.findByText('The file may be incomplete: you may not read part of the data.')).toBeTruthy()
    expect(screen.getByText(/first 50,000 rows/)).toBeTruthy()
    expect(screen.getAllByText('CSV export is incomplete')).toHaveLength(1)
    await waitForIdle()
  })

  it('a failed step saved anyway, and cut at the row bound, still says the file holds the first rows', async () => {
    stubFetch({ headers: { ...outcomes('Error'), 'x-export-truncated': 'true' } })
    renderTable()
    await openMenuAndPick('CSV')
    fireEvent.click(await screen.findByRole('button', { name: 'Export anyway' }))
    expect(await screen.findByText(/first 50,000 rows/)).toBeTruthy()
    expect(clicks).toEqual([{ download: 'export.csv' }])
    await waitForIdle()
  })

  it('no header: saved with no question and no message, as before', async () => {
    stubFetch({})
    renderTable()
    await openMenuAndPick('CSV')
    await waitFor(() => expect(clicks).toEqual([{ download: 'export.csv' }]))
    await waitForIdle()
    expect(screen.queryByText('Export an incomplete file?')).toBeNull()
    expect(screen.queryByText(/may be incomplete/)).toBeNull()
  })
})
