// @vitest-environment jsdom
/**
 * Fields that depend on other fields (mockup screen 04): a field fed by another says what to pick
 * first and, while it loads, what it is loading, inside itself; a failed options load names what
 * failed and the status, with Retry and "Type it"; a field a rule revealed says why it is there.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import { OPTIONS_KEY, VISIBLE_WHEN_KEY } from './fieldKeys'
import { createOptionRegistry } from './fieldOptions'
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

const ref = (id: string) => ({ allowed: true, id, path: `/call?resource=restactions&name=${id}&namespace=demo`, payload: {}, verb: 'GET' as const })
const REFS: ResourcesRefs = { items: [ref('regions'), ref('zones'), ref('namespaces')] }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const REGION_ZONE: JSONSchema4 = {
  type: 'object',
  properties: {
    region: { title: 'Region', type: 'string', [OPTIONS_KEY]: { closed: true, ref: 'regions' } },
    zone: { title: 'Zone', type: 'string', [OPTIONS_KEY]: { closed: true, dependsOn: { field: 'region', param: 'region' }, ref: 'zones' } },
  },
}
const NAMESPACE: JSONSchema4 = {
  type: 'object',
  properties: { namespace: { title: 'Target namespace', type: 'string', [OPTIONS_KEY]: { closed: true, ref: 'namespaces' } } },
}
const SERVICE: JSONSchema4 = {
  type: 'object',
  properties: {
    serviceType: { title: 'Service type', type: 'string', enum: ['ClusterIP', 'NodePort'] },
    nodePort: { title: 'Node port', type: 'integer', [VISIBLE_WHEN_KEY]: { field: 'serviceType', equals: 'NodePort' } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const mount = (schema: JSONSchema4, props: { disabled?: boolean; initialValues?: Record<string, unknown>; onFinish?: (values: unknown) => void } = {}) => {
  const client = new QueryClient()
  const registry = createOptionRegistry()
  return render(
    <QueryClientProvider client={client}>
      <FormRefsContext.Provider value={{ options: registry, resourcesRefs: REFS }}>
        <AntdForm disabled={props.disabled} initialValues={props.initialValues} onFinish={props.onFinish}>
          <SchemaFields schema={schema} />
          <button type='submit'>submit</button>
        </AntdForm>
      </FormRefsContext.Provider>
    </QueryClientProvider>,
  )
}

const placeholderOf = (container: HTMLElement, id: string): string =>
  container.querySelector(`#${id}`)?.closest('.ant-select')?.querySelector('.ant-select-placeholder')?.textContent ?? ''
const selectOf = (container: HTMLElement, id: string) => container.querySelector(`#${id}`)?.closest('.ant-select') as HTMLElement

describe('a field fed by another field', () => {
  it('is disabled before the parent has a value and says what to pick first', () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ status: ['europe-west3'] })))
    const { container } = mount(REGION_ZONE)
    expect(placeholderOf(container, 'zone')).toBe('Choose the region first')
    expect(selectOf(container, 'zone').className).toContain('ant-select-disabled')
    // the old separate note is gone
    expect(screen.queryByText(/waiting for|Choose Region first/i)).toBeNull()
    expect(fetchMock.mock.calls.every(([url]) => !(url as string).includes('name=zones'))).toBe(true)
  })

  it.each([
    ['Account', 'Choose the account first'],
    ['URL', 'Choose the URL first'],
    ['AWS region', 'Choose the AWS region first'],
    ['Hour', 'Choose the hour first'],
  ])('names the parent "%s" as "%s" (lowercased only when its second letter is lowercase)', (title, expected) => {
    const schema: JSONSchema4 = {
      properties: {
        child: { [OPTIONS_KEY]: { closed: true, dependsOn: { field: 'parent', param: 'parent' }, ref: 'zones' }, title: 'Child', type: 'string' },
        parent: { title, type: 'string' },
      },
      type: 'object',
    }
    const { container } = mount(schema)
    expect(placeholderOf(container, 'child')).toBe(expected)
  })

  it('shows an inline loading text inside the field while its options load, then the list', async () => {
    let release: (response: Response) => void = () => undefined
    const holdZones = () => new Promise<Response>((resolve) => { release = resolve })
    fetchMock.mockImplementation((input) => {
      if ((input as string).includes('name=zones')) { return holdZones() }
      return Promise.resolve(json({ status: ['europe-west3'] }))
    })
    const { container } = mount(REGION_ZONE, { initialValues: { region: 'europe-west3' } })
    await waitFor(() => { expect(placeholderOf(container, 'zone')).toBe('Loading zone options for europe-west3…') })
    expect(selectOf(container, 'zone').className).toContain('ant-select-disabled')
    // inline: no page-level spinner
    expect(container.querySelector('.ant-spin')).toBeNull()
    release(json({ status: ['europe-west3-a'] }))
    await waitFor(() => { expect(placeholderOf(container, 'zone')).toBe('Select…') })
    expect(selectOf(container, 'zone').className).not.toContain('ant-select-disabled')
  })
})

describe('a failed options load', () => {
  const failing = () => fetchMock.mockImplementation(() => Promise.resolve(json({}, 503)))

  it('names what failed and the status, with Retry and Type it', async () => {
    failing()
    mount(NAMESPACE)
    const alert = await screen.findByRole('status')
    expect(alert.textContent).toContain('Couldn’t load the choices for target namespace: the list answered 503. You can type one instead.')
    expect(screen.getByText('Retry')).toBeTruthy()
    expect(screen.getByText('Type it')).toBeTruthy()
  })

  it('says so plainly when the list did not answer at all', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('network')))
    mount(NAMESPACE)
    expect((await screen.findByRole('status')).textContent).toContain('the list didn’t answer')
  })

  it('Retry asks again, and the line goes once the list arrives', async () => {
    failing()
    mount(NAMESPACE)
    await screen.findByRole('status')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fetchMock.mockImplementation(() => Promise.resolve(json({ status: ['team-a'] })))
    fireEvent.click(screen.getByText('Retry'))
    await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('Type it turns the field into free text that submits what was typed', async () => {
    failing()
    const onFinish = vi.fn()
    const { container } = mount(NAMESPACE, { onFinish })
    await screen.findByRole('status')
    fireEvent.click(screen.getByText('Type it'))
    await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
    const input = container.querySelector('input#namespace') as HTMLInputElement
    expect(input.closest('.ant-select')).toBeNull()
    fireEvent.change(input, { target: { value: 'team-own' } })
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(onFinish).toHaveBeenCalled() })
    expect(onFinish.mock.calls[0][0]).toEqual({ namespace: 'team-own' })
  })

  it('in a disabled form, Retry and Type it are disabled', async () => {
    failing()
    mount(NAMESPACE, { disabled: true })
    await screen.findByRole('status')
    expect(screen.getByText('Retry').closest('button')?.disabled).toBe(true)
    expect(screen.getByText('Type it').closest('button')?.disabled).toBe(true)
  })
})

const choose = (container: HTMLElement, id: string, option: string) => {
  fireEvent.mouseDown(selectOf(container, id))
  const entries = screen.getAllByText(option, { selector: '.ant-select-item-option-content' })
  fireEvent.click(entries[entries.length - 1])
}

describe('a field a rule revealed', () => {
  const noteText = 'Shown because Service type is NodePort'

  it('says why it appeared, and the note goes with the field', async () => {
    // Another field stands between the one that reveals it and the one revealed: the note is the only thing connecting them.
    const spaced: JSONSchema4 = { ...SERVICE, properties: Object.fromEntries([['serviceType', SERVICE.properties?.serviceType ?? {}], ['label', { title: 'Label', type: 'string' }], ['nodePort', SERVICE.properties?.nodePort ?? {}]]) }
    const { container } = mount(spaced, { initialValues: { serviceType: 'ClusterIP' } })
    expect(container.querySelector('input#nodePort')).toBeNull()
    expect(screen.queryByText(noteText)).toBeNull()
    choose(container, 'serviceType', 'NodePort')
    expect((await screen.findByText(noteText)).closest('.ant-form-item')?.querySelector('input#nodePort')).toBeTruthy()
    choose(container, 'serviceType', 'ClusterIP')
    await waitFor(() => { expect(screen.queryByText(noteText)).toBeNull() })
  })

  it('names the option by its label when the parent has labelled options', () => {
    const schema: JSONSchema4 = {
      properties: {
        replicas: { [VISIBLE_WHEN_KEY]: { equals: 'high', field: 'tier' }, title: 'Replicas', type: 'integer' },
        tier: { enum: ['low', 'high'], oneOf: [{ const: 'low', title: 'Low' }, { const: 'high', title: 'High availability' }], title: 'Tier', type: 'string' },
      },
      type: 'object',
    }
    mount(schema, { initialValues: { tier: 'high' } })
    expect(screen.getByText('Shown because Tier is High availability')).toBeTruthy()
  })

  it('a notEmpty rule says the parent has a value', () => {
    const schema: JSONSchema4 = {
      properties: {
        'AWS region': { title: 'AWS region', type: 'string' },
        label: { title: 'Label', type: 'string' },
        nodePort: { [VISIBLE_WHEN_KEY]: { field: 'AWS region', notEmpty: true }, title: 'Node port', type: 'integer' },
      },
      type: 'object',
    }
    mount(schema, { initialValues: { 'AWS region': 'eu-west-1' } })
    expect(screen.getByText('Shown because AWS region has a value')).toBeTruthy()
  })

  it('names the value by the label an options parent showed', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ status: [{ label: 'Frankfurt', value: 'europe-west3' }] })))
    const schema: JSONSchema4 = {
      // A field between the two, so the note is the only thing connecting them.
      properties: Object.fromEntries([
        ['region', { [OPTIONS_KEY]: { closed: true, ref: 'regions' }, title: 'Region', type: 'string' }],
        ['label', { title: 'Label', type: 'string' }],
        ['zone', { [VISIBLE_WHEN_KEY]: { equals: 'europe-west3', field: 'region' }, title: 'Zone', type: 'string' }],
      ]),
      type: 'object',
    }
    const { container } = mount(schema)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalled() })
    fireEvent.mouseDown(selectOf(container, 'region'))
    fireEvent.click(await screen.findByText('Frankfurt'))
    expect(await screen.findByText('Shown because Region is Frankfurt')).toBeTruthy()
  })

  it('joins several equals rules, and writes nothing for a rule it has no words for', () => {
    const both: JSONSchema4 = {
      properties: {
        a: { title: 'A', type: 'string' },
        b: { title: 'B', type: 'string' },
        c: { [VISIBLE_WHEN_KEY]: { all: [{ equals: 'x', field: 'a' }, { equals: 'y', field: 'b' }] }, title: 'C', type: 'string' },
        d: { [VISIBLE_WHEN_KEY]: { field: 'a', unknown: true }, title: 'D', type: 'string' },
      },
      type: 'object',
    }
    mount(both, { initialValues: { a: 'x', b: 'y' } })
    expect(screen.getByText('Shown because A is x and B is y')).toBeTruthy()
    expect(screen.queryAllByText(/Shown because/)).toHaveLength(1)
  })
  it('writes no note when the field that reveals it is drawn directly above', () => {
    mount(SERVICE, { initialValues: { serviceType: 'NodePort' } })
    expect(screen.getByLabelText('Node port')).toBeTruthy()
    expect(screen.queryByText(/Shown because/)).toBeNull()
  })

  it('writes the note when another field stands between them, and when the rule also tests a field that is not above', () => {
    const between: JSONSchema4 = {
      properties: {
        a: { title: 'A', type: 'string' },
        b: { title: 'B', type: 'string' },
        c: { [VISIBLE_WHEN_KEY]: { all: [{ equals: 'x', field: 'a' }, { equals: 'y', field: 'b' }] }, title: 'C', type: 'string' },
        d: { title: 'D', type: 'string' },
        f: { [VISIBLE_WHEN_KEY]: { equals: 'x', field: 'a' }, title: 'F', type: 'string' },
      },
      type: 'object',
    }
    mount(between, { initialValues: { a: 'x', b: 'y' } })
    // c is under b but its rule also tests a; f is under d, not under a.
    expect(screen.getByText('Shown because A is x and B is y')).toBeTruthy()
    expect(screen.getByText('Shown because A is x')).toBeTruthy()
  })

  it('writes no note when every field the rule tests is the one directly above, even with several tests on it', () => {
    const same: JSONSchema4 = {
      properties: {
        a: { title: 'A', type: 'string' },
        b: { [VISIBLE_WHEN_KEY]: { all: [{ equals: 'x', field: 'a' }, { field: 'a', notEmpty: true }] }, title: 'B', type: 'string' },
      },
      type: 'object',
    }
    mount(same, { initialValues: { a: 'x' } })
    expect(screen.getByLabelText('B')).toBeTruthy()
    expect(screen.queryByText(/Shown because/)).toBeNull()
  })
})
