// @vitest-environment jsdom
/**
 * The options a RESTAction lists, drawn by OptionsInput through the shared helper: the native tooltip of a row says the title and the
 * description as written; the lower-case search text is not what a person reads on hover.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import { OPTIONS_KEY } from './fieldKeys'
import { SchemaFields } from './SchemaFields'
import { FormRefsContext } from './useFieldOptions'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } } }),
}))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'token-1' }))

afterEach(() => { cleanup() })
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
const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

const REFS: ResourcesRefs = { items: [{ allowed: true, id: 'regions', path: '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=regions&namespace=demo', payload: {}, verb: 'GET' }] }

describe('OptionsInput: the tooltip of a row', () => {
  it('says the title and the description as written, not the lower-case search text', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: [{ description: 'Ireland · Prod', label: 'EU West', value: 'eu-west-1' }, { label: 'US East', value: 'us-east-1' }] }), { status: 200 }))
    const schema: JSONSchema4 = { properties: { region: { [OPTIONS_KEY]: { closed: true, ref: 'regions' }, title: 'Region', type: 'string' } }, type: 'object' }
    const client = new QueryClient()
    const Harness = () => {
      const [form] = AntdForm.useForm()
      return (
        <QueryClientProvider client={client}>
          <FormRefsContext.Provider value={{ resourcesRefs: REFS }}>
            <AntdForm form={form}><SchemaFields schema={schema} /></AntdForm>
          </FormRefsContext.Provider>
        </QueryClientProvider>
      )
    }
    const { container } = render(<Harness />)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    fireEvent.mouseDown(container.querySelector('.ant-select') as HTMLElement)
    await screen.findByText('US East')
    const rows = [...document.querySelectorAll('.ant-select-item-option')]
    expect(rows.map((row) => row.getAttribute('title'))).toEqual(['EU West', 'US East'])
    expect(rows[0].querySelector('span[title]')?.getAttribute('title')).toBe('EU West – Ireland · Prod')
  })
})
