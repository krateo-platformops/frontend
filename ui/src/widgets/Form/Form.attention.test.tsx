// @vitest-environment jsdom
/**
 * Errors, wherever they are in the form (mockup screens 06 and 07): a failed submit counts the
 * failing fields per section on the section navigator and in the action bar, and "Go to next" walks
 * them; a refusal of the cluster is counted the same way; any other failure of the submit is shown
 * inline above the action bar, with the form and its values kept.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionFailure } from '../../hooks/actionFailure'

import Form, { type FormWidgetData } from './Form'

const state = vi.hoisted((): { causes: unknown[]; failure: ActionFailure | null } => ({
  causes: [] as unknown[],
  failure: null,
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({
    handleAction: (...args: unknown[]) => {
      const onRefused = args[8] as ((causes: unknown[]) => boolean) | undefined
      const onFailed = args[10] as ((failure: unknown) => boolean) | undefined
      if (state.failure) {
        onFailed?.(state.failure)
      } else {
        onRefused?.(state.causes)
      }
      return Promise.resolve()
    },
    isActionLoading: false,
  }),
}))
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoistedVi } = await import('vitest')
  return { default: () => ({ message: {}, modal: {}, notification: { error: hoistedVi.fn(), info: hoistedVi.fn(), success: hoistedVi.fn() } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
beforeEach(() => {
  state.causes = []
  state.failure = null
})
afterEach(() => { cleanup() })

/**
 * Optional fields that make the two-section form big enough to be framed with a rail (sections.ts isFramed: two sections
 * carry a rail only above eight fields). They are never required, so no count or label below changes.
 */
const spare = (prefix: string, count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`${prefix}${index}`, { title: `${prefix} ${index}`, type: 'string' }]))

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const SCHEMA = {
  type: 'object',
  required: ['account', 'storage'],
  properties: {
    account: { title: 'Account', type: 'object', required: ['owner', 'team'], properties: { owner: { title: 'Owner', type: 'string' }, team: { title: 'Team', type: 'string' }, ...spare('note', 4) } },
    storage: { title: 'Storage', type: 'object', required: ['size'], properties: { size: { title: 'Storage size', type: 'string' }, ...spare('tier', 3) } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  schema: SCHEMA,
  submitActionId: 'submit',
  ...extra,
})

const open = (data: FormWidgetData = widgetData()) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
const submit = () => {
  fireEvent.submit(document.querySelector('form') as HTMLFormElement)
}
const rail = () => [...document.querySelectorAll('nav > button')].map((button) => ({
  badge: button.querySelector('[data-section-error]')?.textContent ?? null,
  current: button.getAttribute('aria-current'),
  name: button.firstElementChild?.textContent,
}))
const status = () => document.querySelector('[data-form-attention]') as HTMLElement
const fill = (id: string, value: string) => { fireEvent.change(document.querySelector<HTMLElement>(`[id$="__${id}"]`) as HTMLInputElement, { target: { value } }) }

describe('screen 06: errors in every section are findable', () => {
  it('counts the failing fields per section on the rail, in text, and marks the section in view', async () => {
    open()
    submit()
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual(['2 errors', '1 error']) })
    expect(rail().map((item) => item.name)).toEqual(['Account', 'Storage'])
    expect(rail().map((item) => item.current)).toEqual(['true', null])
  })

  it('says in the action bar how many fields need attention, with the first labels', async () => {
    open()
    submit()
    await waitFor(() => { expect(status().textContent).toContain('3 fields need attention') })
    expect(status().textContent).toContain('Owner, Team, Storage size')
    expect(status().getAttribute('aria-live')).toBe('polite')
    expect(within(status()).getByRole('button', { name: 'Go to next' })).toBeTruthy()
  })

  it('starts on the first failing field, and Go to next walks to the others in order, switching section', async () => {
    open()
    submit()
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__account_owner$/) })
    const goNext = () => {
      act(() => { fireEvent.click(within(status()).getByRole('button', { name: 'Go to next' })) })
    }
    goNext()
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__account_team$/) })
    goNext()
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__storage_size$/) })
    expect(rail().map((item) => item.current)).toEqual([null, 'true'])
    goNext()
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__account_owner$/) })
  })

  it('fixing a field updates the counts, and the status goes when the last is fixed', async () => {
    open()
    submit()
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual(['2 errors', '1 error']) })
    fill('account_owner', 'ada')
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual(['1 error', '1 error']) })
    expect(status().textContent).toContain('2 fields need attention')
    fill('account_team', 'core')
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual([null, '1 error']) })
    expect(within(status()).getByRole('button', { name: 'Go to it' })).toBeTruthy()
    fill('storage_size', '1Gi')
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual([null, null]) })
    await waitFor(() => { expect(status().textContent).toBe('All required fields filled') })
  })
})

describe('screen 07: when the cluster refuses fields', () => {
  const cause = (field: string) => ({ field, message: 'Required value', reason: 'FieldValueRequired' })

  it('counts the refused fields on the rail and says "The cluster refused N values"', async () => {
    const data = widgetData({ initialValues: { account: { owner: 'ada', team: 'core' }, storage: { size: '1Gi' } } })
    state.causes = [cause('spec.account.team'), cause('spec.storage.size')]
    open(data)
    submit()
    await waitFor(() => { expect(rail().map((item) => item.badge)).toEqual(['1 error', '1 error']) })
    expect(status().textContent).toContain('The cluster refused 2 values')
    expect(within(status()).getByRole('button', { name: 'Go to it' })).toBeTruthy()
  })

  it('Go to it takes the person to the refused field', async () => {
    const data = widgetData({ initialValues: { account: { owner: 'ada', team: 'core' }, storage: { size: '1Gi' } } })
    state.causes = [cause('spec.storage.size')]
    open(data)
    submit()
    await waitFor(() => { expect(status().textContent).toContain('The cluster refused 1 value') })
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__storage_size$/) })
    ;(document.querySelector<HTMLElement>('[id$="__account_owner"]') as HTMLElement).focus()
    act(() => { fireEvent.click(within(status()).getByRole('button', { name: 'Go to it' })) })
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__storage_size$/) })
  })
})

describe('screen 07: any other failure of the submit is inline, above the action bar', () => {
  const failures: Array<[string, ActionFailure, string]> = [
    ['403', { kind: 'http', message: 'User "ada" cannot create resource "postgresclusters" in API group "g" in the namespace "team-payments"', reason: 'Forbidden', status: 403 }, 'You can’t create postgresclusters in team-payments'],
    ['409', { kind: 'http', message: 'already exists', reason: 'AlreadyExists', status: 409 }, 'This conflicts with what’s already there'],
    ['500', { kind: 'http', message: 'boom', reason: 'InternalError', status: 500 }, 'The cluster had a problem'],
    ['network', { kind: 'network', message: 'Failed to fetch', reason: 'TypeError', timeout: false }, 'Couldn’t reach the server'],
  ]
  const valid = () => widgetData({ initialValues: { account: { owner: 'ada', team: 'core' }, storage: { size: '1Gi' } } })

  it.each(failures)('%s: an alert, with the form and its values kept', async (_name, failure, title) => {
    state.failure = failure
    open(valid())
    submit()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(title)
    expect((document.querySelector<HTMLElement>('[id$="__account_owner"]') as HTMLInputElement).value).toBe('ada')
    // Directly above the action bar: the alert comes right before it in the form's column.
    expect(alert.closest('[data-form-failure]')?.parentElement?.nextElementSibling?.querySelector('button[type="submit"]')).toBeTruthy()
  })

  it('goes at the next submit', async () => {
    state.failure = failures[2][1]
    open(valid())
    submit()
    await screen.findByRole('alert')
    state.failure = null
    submit()
    await waitFor(() => { expect(screen.queryByRole('alert')).toBeNull() })
  })
})
