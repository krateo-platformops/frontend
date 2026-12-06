// @vitest-environment jsdom
/**
 * The Review step of a Form (mockup screen 08): configure, Review, Edit back to a section with focus,
 * Review again, send, with the review staying on screen while it is sent.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import Form, { type FormWidgetData } from './Form'

const spies = vi.hoisted(() => ({ loading: false, submitted: [] as unknown[] }))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: (_action: unknown, _refs: unknown, values: unknown) => { spies.submitted.push(values); return Promise.resolve() }, isActionLoading: spies.loading }),
}))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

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
beforeEach(() => {
  spies.loading = false
  spies.submitted = []
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
export const REVIEW_SCHEMA = {
  type: 'object',
  title: 'postgres-cluster',
  required: ['name', 'namespace', 'storage'],
  properties: {
    name: { type: 'string', title: 'Name' },
    namespace: { type: 'string', title: 'Namespace' },
    strategy: { type: 'string', title: 'Primary update strategy', default: 'unsupervised' },
    image: { type: 'string', title: 'Image name' },
    storage: {
      type: 'object',
      title: 'Storage and resources',
      required: ['size'],
      properties: {
        size: { type: 'string', title: 'Storage size' },
        resources: {
          type: 'object',
          title: 'Resources',
          properties: {
            requests: { type: 'object', title: 'requests', properties: { cpu: { type: 'string', title: 'CPU' } } },
            limits: { type: 'object', title: 'limits', properties: { cpu: { type: 'string', title: 'CPU', default: '500m' } } },
          },
        },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const ACTIONS = { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' as const }] }

export const refs = (verb: 'POST' | 'PUT' | 'PATCH', payload: object = {}) => ({ items: [{ allowed: true, id: 'ref', path: '/call', payload, verb }] })

const tree = (extra: Partial<FormWidgetData> = {}, resourcesRefs = refs('POST')) => (
  <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: ['/intake/'] })}>
    <Form resourcesRefs={resourcesRefs} uid='u' widgetData={{
      actions: ACTIONS,
      initialValues: { name: 'orders-db', namespace: 'team-payments', storage: { resources: { limits: { cpu: '500m' }, requests: { cpu: '500m' } }, size: '20Gi' } },
      reviewBeforeSubmit: true,
      schema: REVIEW_SCHEMA,
      submitActionId: 'submit',
      ...extra,
    }}
    />
  </WidgetTransportProvider>
)

const open = (extra: Partial<FormWidgetData> = {}, resourcesRefs = refs('POST')) => {
  const result = render(tree(extra, resourcesRefs))
  /** render again, so the Form reads what the mocked action says now (`spies.loading`) */
  const refresh = async () => {
    await act(async () => {
      result.rerender(tree(extra, resourcesRefs))
      await Promise.resolve()
    })
  }
  return { ...result, refresh }
}

const toReview = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Review →' }))
  await screen.findByRole('heading', { level: 3 })
}

/** a field by the id antd gives it: its path */
const field = (container: HTMLElement, id: string) => container.querySelector(`#${id}`) as HTMLElement

const group = (container: HTMLElement, id: string) => container.querySelector(`[data-review-group="${id}"]`) as HTMLElement

describe('the Review step', () => {
  it('says what will happen to what, with the blueprint above it', async () => {
    const { container } = open()
    await toReview()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Create orders-db in team-payments')
    expect(container.textContent).toContain('Review · postgres-cluster')
    expect(container.textContent).toContain('This is what will be sent. Values marked default were left as they were.')
    expect(screen.getByRole('heading', { level: 3 })).toBe(document.activeElement)
  })

  it('says Update for a PUT or a PATCH', async () => {
    open({}, refs('PATCH'))
    await toReview()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Update orders-db in team-payments')
  })

  it('falls back to the kind the action writes when the schema has no title, and to a shorter title with no name field', async () => {
    const { container } = open({ initialValues: { storage: { size: '1Gi' } }, schema: { ...REVIEW_SCHEMA, properties: { storage: REVIEW_SCHEMA.properties.storage }, required: ['storage'], title: undefined } }, refs('POST', { kind: 'Database' }))
    await toReview()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Review before creating')
    expect(container.textContent).toContain('Review · Database')
  })

  it('shows the steps, the sections in the form order, and the rows under each', async () => {
    const { container } = open()
    await toReview()
    expect(container.textContent).toContain('Configure')
    expect([...container.querySelectorAll('[data-review-group]')].map((each) => each.getAttribute('data-review-group'))).toEqual(['__location__', '__general__', 'storage'])
    expect(within(group(container, 'storage')).getByText('Resources · requests')).toBeTruthy()
    expect(within(group(container, 'storage')).getByText('Resources · limits')).toBeTruthy()
  })

  it('marks defaults, hides them with the toggle, and collapses what is unset to one line', async () => {
    const { container } = open()
    await toReview()
    const general = group(container, '__general__')
    const location = group(container, '__location__')
    expect(within(general).getAllByText('default')).toHaveLength(1)
    expect(within(general).getByText('Image name').nextElementSibling?.textContent).toBe('Not set')

    await userEvent.click(screen.getByRole('checkbox', { name: 'Show defaults' }))
    expect(within(general).queryByText('Primary update strategy')).toBeNull()
    expect(within(location).getByText('Name')).toBeTruthy()
    // the limits group had only a default: its sub-heading goes with it
    expect(within(group(container, 'storage')).queryByText('Resources · limits')).toBeNull()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Show defaults' }))
    expect(within(general).getByText('Primary update strategy')).toBeTruthy()
  })

  it('counts the values you set and the defaults in the action bar', async () => {
    const { container } = open()
    await toReview()
    expect(container.querySelector('[data-form-review-counts]')?.textContent).toBe('4 values you set · 2 defaults')
  })

  it('shows a value as typed: markup in it is text', async () => {
    const { container } = open({ initialValues: { name: '<img src=x onerror=alert(1)>', namespace: 'n', storage: { size: '1Gi' } } })
    await toReview()
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('Edit goes back to that section with focus on its first field, and Review comes back with the new value', async () => {
    const { container } = open()
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Storage and resources' }))
    await waitFor(() => { expect(screen.queryByRole('heading', { level: 3 })).toBeNull() })
    await waitFor(() => { expect(document.activeElement).toBe(field(container, 'storage_size')) })
    const storage = container.querySelector('form')?.querySelector('[data-form-section="storage"]')
    expect((storage as HTMLElement).style.display).not.toBe('none')

    fireEvent.change(field(container, 'storage_size'), { target: { value: '50Gi' } })
    await toReview()
    expect(group(container, 'storage').textContent).toContain('50Gi')
  })

  it('Edit on the first group puts focus on its first field', async () => {
    const { container } = open()
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Name and location' }))
    await waitFor(() => { expect(document.activeElement).toBe(field(container, 'name')) })
  })

  it('Back returns to the form with every value kept', async () => {
    const { container } = open()
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: '← Back to edit' }))
    await waitFor(() => { expect((field(container, 'name') as HTMLInputElement).value).toBe('orders-db') })
  })

  it('sends the reviewed values', async () => {
    open()
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => { expect(spies.submitted).toHaveLength(1) })
    expect(spies.submitted[0]).toMatchObject({ name: 'orders-db', namespace: 'team-payments' })
  })
})

describe('while it is sent', () => {
  it('keeps the review mounted, with the primary button busy and the way back closed', async () => {
    const { container, refresh } = open()
    await toReview()
    spies.loading = true
    await refresh()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Create orders-db in team-payments')
    expect(container.querySelector('[data-form-review]')).not.toBeNull()
    expect(container.querySelector('.ant-spin')).toBeNull()
    const busy = screen.getByRole('button', { name: /Creating…/ })
    expect(busy.classList.contains('ant-btn-loading')).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '← Back to edit' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Edit Storage and resources' }).disabled).toBe(true)
    expect(group(container, 'storage').textContent).toContain('20Gi')
  })

  it('says Saving… for an update', async () => {
    const { refresh } = open({}, refs('PUT'))
    await toReview()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    spies.loading = true
    await refresh()
    expect(screen.getByRole('button', { name: /Saving…/ })).toBeTruthy()
  })

  it('keeps the form swapped for the spinner when there is no review to keep', () => {
    spies.loading = true
    const { container } = open({ reviewBeforeSubmit: false })
    expect(container.querySelector('.ant-spin')).not.toBeNull()
  })
})
