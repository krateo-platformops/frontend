// @vitest-environment jsdom
/**
 * The export control when the data says the file cannot, or will not wholly, be had: `exportDisabledReason` locks it with
 * the reason, `exportIncompleteReason` is asked before the file is saved, and it is locked while the rows are the previous answer.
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

import { StaleAnswerProvider } from '../../context/StaleAnswerContext'

import Table from './Table'
import type { TableWidgetData } from './Table'

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })

const widgetData = (extra: Record<string, string>) => ({
  columns: [{ title: 'Name', valueKey: 'name' }],
  dataSource: [[cell('name', 'alpha')]],
  ...extra,
} as unknown as TableWidgetData)

const exportRequestFor = (query: string) => ({ extras: null, url: `http://sp/export?resource=tables&${query}` })

const requested: string[] = []
let saved = 0

const renderTable = (extra: Record<string, string> = {}, stale = false) => render(
  <MemoryRouter>
    <App>
      <StaleAnswerProvider value={stale}>
        <Table exportRequestFor={exportRequestFor} resourcesRefs={{ items: [] }} uid='t1' widgetData={widgetData(extra)} />
      </StaleAnswerProvider>
    </App>
  </MemoryRouter>,
)

const pickCsv = async () => {
  fireEvent.click(screen.getByLabelText('Export'))
  await waitFor(() => expect(screen.getByText('CSV')).toBeTruthy())
  fireEvent.click(screen.getByText('CSV'))
}

beforeEach(() => {
  requested.length = 0
  saved = 0
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { saved += 1 })
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
  vi.stubGlobal('fetch', (url: string) => {
    requested.push(url)
    return Promise.resolve(new Response('a\n1\n', { status: 200 }))
  })
})

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await new Promise((resolve) => { setTimeout(resolve, 0) })
})

describe('exportDisabledReason', () => {
  it('greys the control, offers no format and asks for nothing', () => {
    renderTable({ exportDisabledReason: 'The records were not read.' })

    const button = screen.getByLabelText('Export')
    expect((button as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button)
    expect(screen.queryByText('CSV')).toBeNull()
    expect(requested).toHaveLength(0)
  })

  it('says the reason to the keyboard and on hover', async () => {
    renderTable({ exportDisabledReason: 'The records were not read.' })

    const wrapper = screen.getByRole('group', { name: 'Export: The records were not read.' })
    expect(wrapper.tabIndex).toBe(0)
    fireEvent.mouseEnter(wrapper)
    await waitFor(() => expect(screen.getByRole('tooltip').textContent).toBe('The records were not read.'))
  })

  it('empty is no lock', () => {
    renderTable({ exportDisabledReason: '' })

    expect(screen.getByLabelText<HTMLButtonElement>('Export').disabled).toBe(false)
  })
})

describe('the previous answer on screen', () => {
  it('locks the control until the new rows are there', () => {
    renderTable({}, true)

    expect(screen.getByLabelText<HTMLButtonElement>('Export').disabled).toBe(true)
    expect(screen.getByRole('group', { name: 'Export: The list is still loading.' })).toBeTruthy()
  })
})

describe('exportIncompleteReason', () => {
  const REASON = 'The file holds the latest 200 of 5000 records.'

  it('asks with the sentence before saving, and saves on yes', async () => {
    renderTable({ exportIncompleteReason: REASON })
    await pickCsv()

    await waitFor(() => expect(screen.getByText(REASON)).toBeTruthy())
    expect(screen.queryByText('Part of the data could not be read, so the file may be incomplete.')).toBeNull()
    expect(saved).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Export anyway' }))
    await waitFor(() => expect(saved).toBe(1))
  })

  it('saves nothing on cancel', async () => {
    renderTable({ exportIncompleteReason: REASON })
    await pickCsv()

    await waitFor(() => expect(screen.getByText(REASON)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText(REASON)).toBeNull())
    expect(saved).toBe(0)
  })

  it('empty asks nothing', async () => {
    renderTable({ exportIncompleteReason: '' })
    await pickCsv()

    await waitFor(() => expect(saved).toBe(1))
    expect(screen.queryByText('Export an incomplete file?')).toBeNull()
  })
})
