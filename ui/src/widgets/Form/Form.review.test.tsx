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
const field = (container: HTMLElement, id: string) => container.querySelector(`[id$="__${id}"]`) as HTMLElement

const group = (container: HTMLElement, id: string) => container.querySelector(`[data-review-group="${id}"]`) as HTMLElement

describe('the Review step', () => {
  it('says what will happen to what, with the blueprint above it', async () => {
    const { container } = open()
    await toReview()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Create orders-db in team-payments')
    expect(container.textContent).toContain('postgres-cluster')
    expect(container.textContent).toContain('This is what will be sent. Values marked default were left as they were.')
    expect(screen.getByRole('heading', { level: 3 })).toBe(document.activeElement)
  })

  it('names what is reviewed above the title and does not repeat the step the stepper and the title already say', async () => {
    const { container } = open()
    await toReview()
    const eyebrow = container.querySelector('[class*="reviewEyebrow"]')
    expect(eyebrow?.textContent).toBe('postgres-cluster')
    expect(eyebrow?.textContent).not.toMatch(/review/i)
  })

  it('has no eyebrow when there is no name to put in it', async () => {
    const { container } = open({ schema: { ...REVIEW_SCHEMA, title: undefined } }, refs('POST', { kind: '' }))
    await toReview()
    expect(container.querySelector('[class*="reviewEyebrow"]')).toBeNull()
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
    expect(container.textContent).toContain('Database')
  })

  it('draws no stepper of its own, the sections in the form order, and the rows under each', async () => {
    const { container } = open()
    await toReview()
    expect(container.querySelector('[data-form-review] .ant-steps')).toBeNull()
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
    // what is unset is one line, never a joined list of names; it opens to the grouped list
    expect(within(general).queryByText('Image name')).toBeNull()
    await userEvent.click(within(general).getByRole('button', { name: '1 field not set' }))
    expect(within(general).getByText('Image name').nextElementSibling?.textContent).toBe('Not set')

    await userEvent.click(screen.getByText('Hide defaults'))
    expect(within(general).queryByRole('button', { name: /not set$/ })).toBeNull()
    expect(within(general).queryByText('Primary update strategy')).toBeNull()
    expect(within(location).getByText('Name')).toBeTruthy()
    // the limits group had only a default: its sub-heading goes with it
    expect(within(group(container, 'storage')).queryByText('Resources · limits')).toBeNull()

    await userEvent.click(screen.getByText('Show defaults'))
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

  it('keeps the form on screen when there is no review, its primary button busy and its fields holding what is sent', () => {
    spies.loading = true
    const { container } = open({ reviewBeforeSubmit: false })
    expect(container.querySelector('.ant-spin')).toBeNull()
    expect(container.querySelector('form')).not.toBeNull()
    const primary = container.querySelector<HTMLButtonElement>('button[type="submit"]')
    expect(primary?.classList.contains('ant-btn-loading')).toBe(true)
    expect(container.querySelector<HTMLInputElement>('input[id$="_name"]')?.disabled).toBe(true)
  })
})

describe('the Review step: buttonConfig.primary.danger', () => {
  it('draws the primary of the Review as an antd danger button', async () => {
    open({ buttonConfig: { primary: { danger: true, label: 'Delete' } } })
    await toReview()
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('ant-btn-dangerous')
  })

  it('CONTROL: without it the primary of the Review is not danger', async () => {
    open({ buttonConfig: { primary: { label: 'Delete' } } })
    await toReview()
    expect(screen.getByRole('button', { name: 'Delete' }).className).not.toContain('ant-btn-dangerous')
  })
})

describe('the summary header and the switch', () => {
  it('says how many values you set, defaults kept and fields left unset: the numbers the action bar counts', async () => {
    const { container } = open()
    await toReview()
    const facts = container.querySelector('[data-form-review-facts]')?.textContent ?? ''
    expect(facts).toContain('4 values you set')
    expect(facts).toContain('2 defaults kept')
    expect(facts).toContain('left unset')
    expect(container.querySelector('[data-form-review-counts]')?.textContent).toBe('4 values you set · 2 defaults')
  })

  it('names the version after the blueprint when the schema carries one, and only then', async () => {
    const withVersion = open({ schema: { ...REVIEW_SCHEMA, version: 'v0.2.112' } })
    await toReview()
    expect(withVersion.container.textContent).toContain('postgres-cluster · v0.2.112')
    cleanup()
    const without = open()
    await toReview()
    expect(without.container.textContent).toContain('postgres-cluster')
    expect(without.container.textContent).not.toContain('postgres-cluster ·')
  })

  it('switches between all the values and the person\'s own, Show defaults first, in a switch that replaces the checkbox', async () => {
    const { container } = open()
    await toReview()
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Show defaults' }).checked).toBe(true)
    expect(screen.queryByRole('checkbox', { name: 'Show defaults' })).toBeNull()
    expect(container.querySelector('[data-form-review] .ant-steps')).toBeNull()
    expect(container.textContent).not.toContain('Fields come from')
    await userEvent.click(screen.getByText('Hide defaults'))
    expect(within(group(container, '__general__')).queryAllByText('default')).toHaveLength(0)
  })

  it('draws the sections map with a dot per section, and every section is in it', async () => {
    const { container } = open()
    await toReview()
    const nav = within(screen.getByRole('navigation', { name: 'Sections' }))
    expect(nav.getAllByRole('button').map((each) => each.getAttribute('data-review-nav-state'))).toEqual(['set', 'defaults', 'set'])
    expect(container.querySelectorAll('[data-review-dot]').length).toBeGreaterThanOrEqual(3)
  })
})
