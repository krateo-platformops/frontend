// @vitest-environment jsdom
/**
 * A `result` with `items`: widgets drawn inside the Result a submit answers with, under its text and above its
 * actions. The rule that carries the `result` (a response, a check answer, the missing link extras) is what
 * chooses it, so a child shows only under its own Result.
 *
 * `WidgetRenderer` is a stand-in that draws a real nested Form for the endpoint `/nested` and the endpoint's
 * name for anything else, so the nested Form's own submit is the real one.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FragmentExtrasProvider } from '../../context/PageRootContext'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { ResourcesRefs } from '../../types/Widget'

import Form, { type FormWidgetData } from './Form'

const NESTED: FormWidgetData = {
  buttonConfig: { primary: { label: 'Send a new link' } },
  stringSchema: JSON.stringify({ properties: { email: { title: 'Email', type: 'string' } }, type: 'object' }),
  submitPost: {
    path: '/intake/resend',
    responses: [{ result: { status: 'success', title: 'A new link is on its way.' }, when: { status: [202] } }],
  },
}

const holder = vi.hoisted(() => ({ Form: undefined as unknown as typeof Form, NESTED: undefined as unknown as FormWidgetData }))
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    if (widgetEndpoint === '/nested') { return <holder.Form resourcesRefs={{ items: [{ id: 'nested', path: '/nested' }] } as never} uid='nested' widgetData={holder.NESTED} /> }
    return <i data-testid='child'>{widgetEndpoint}</i>
  },
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined, warning: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

library.add(fas)
holder.Form = Form
holder.NESTED = NESTED

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
const reply = (status: number, body?: unknown) =>
  fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })))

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
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const refs = (...ids: { allowed?: boolean; id: string; path: string }[]): ResourcesRefs => ({ items: ids } as unknown as ResourcesRefs)
const REFS = refs({ id: 'nested', path: '/nested' }, { id: 'note', path: '/widgets/note' })

const FORM: FormWidgetData = {
  buttonConfig: { primary: { label: 'Confirm' } },
  stringSchema: JSON.stringify({ properties: { username: { title: 'Username', type: 'string' } }, type: 'object' }),
  submitPost: {
    path: '/intake/confirmations',
    requiresExtras: { keys: ['s'], result: { extra: [{ href: '/start', kind: 'button', label: 'Start again' }], items: [{ resourceRefId: 'note' }], status: 'warning', title: 'This link has expired.' } },
    responses: [
      { result: { extra: [{ href: '/start', kind: 'button', label: 'Start again' }], items: [{ resourceRefId: 'nested' }], status: 'warning', title: 'This link has expired.' }, when: { bodyField: 'status', equals: ['expired'], status: [200] } },
      { result: { status: 'success', title: 'Thanks.' }, when: { bodyField: 'status', equals: ['filed'], status: [200] } },
    ],
  },
}

const renderForm = (widgetData: FormWidgetData, extras: Record<string, string> = { s: 'x' }, resourcesRefs: ResourcesRefs = REFS, deniedRefIds?: string[]) => render(
  <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: ['/intake/'] })}>
    <FragmentExtrasProvider value={extras}>
      <Form deniedRefIds={deniedRefIds} resourcesRefs={resourcesRefs} uid='u' widgetData={widgetData} />
    </FragmentExtrasProvider>
  </WidgetTransportProvider>,
)

describe('a Result\'s items', () => {
  it('draws a child under its own Result: the one the matching response carries', async () => {
    reply(200, { status: 'expired' })
    renderForm(FORM)
    fireEvent.click(screen.getByText('Confirm'))
    expect(await screen.findByText('This link has expired.')).toBeTruthy()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.queryByTestId('child')).toBeNull()
  })

  it('draws no child under a Result whose rule carries none, and the form\'s own Result is what it was', async () => {
    reply(200, { status: 'filed' })
    renderForm(FORM)
    fireEvent.click(screen.getByText('Confirm'))
    expect(await screen.findByText('Thanks.')).toBeTruthy()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByTestId('child')).toBeNull()
  })

  it('the Result the missing link extras give carries its own child, drawn from the first render with nothing sent', () => {
    renderForm(FORM, {})
    expect(screen.getByText('This link has expired.')).toBeTruthy()
    expect(screen.getByTestId('child').textContent).toBe('/widgets/note')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('draws the child above the actions', () => {
    renderForm(FORM, {})
    const child = screen.getByTestId('child')
    const action = screen.getByText('Start again')
    expect(child.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a nested Form posts its own submit, to its own path, and answers with its own Result', async () => {
    reply(200, { status: 'expired' })
    renderForm(FORM)
    fireEvent.click(screen.getByText('Confirm'))
    await screen.findByLabelText('Email')
    reply(202, { status: 'received' })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } })
    fireEvent.click(screen.getByText('Send a new link'))
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/intake/resend')
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body as string)).toMatchObject({ email: 'jane@example.com' })
    expect(await screen.findByText('A new link is on its way.')).toBeTruthy()
    // The outer Result is still there above it.
    expect(screen.getByText('This link has expired.')).toBeTruthy()
  })

  it('a reference nothing resolves is shown as a part that cannot be shown, in plain words (no id); one the caller may not read draws nothing', () => {
    const lost: FormWidgetData = { ...FORM, submitPost: { ...FORM.submitPost!, requiresExtras: { keys: ['s'], result: { items: [{ resourceRefId: 'typo' }, { resourceRefId: 'denied' }], status: 'warning', title: 'Gone.' } } } }
    renderForm(lost, {}, refs({ id: 'note', path: '/widgets/note' }), ['denied'])
    expect(screen.getAllByText('This part of the page can’t be shown')).toHaveLength(1)
    expect(screen.queryByText(/resourceRefId|typo|denied/)).toBeNull()
  })

  it('absent `items` is a Result as it was: actions only, no wrapper for the children', () => {
    const plain: FormWidgetData = { ...FORM, submitPost: { ...FORM.submitPost!, requiresExtras: { keys: ['s'], result: { extra: [{ href: '/start', kind: 'button', label: 'Start again' }], status: 'warning', title: 'Gone.' } } } }
    const { container } = renderForm(plain, {})
    expect(screen.getByText('Gone.')).toBeTruthy()
    expect(within(container).getByText('Start again')).toBeTruthy()
    expect(container.querySelector('[class*="resultItems"]')).toBeNull()
  })

  it('stops at two Results deep: a third level\'s items are dropped, once in the console', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const deep: FormWidgetData = { ...FORM, submitPost: { ...FORM.submitPost!, requiresExtras: { keys: ['s'], result: { items: [{ resourceRefId: 'nested' }], status: 'warning', title: 'Level one.' } } } }
    // The nested Form answers with a Result that nests a Form again, and that one again.
    NESTED.submitPost = { ...NESTED.submitPost!, requiresExtras: { keys: ['s'], result: { items: [{ resourceRefId: 'nested' }], status: 'warning', title: 'Level two.' } } }
    renderForm(deep, {})
    expect(screen.getAllByText('Level one.')).toHaveLength(1)
    // Level two is drawn twice (the second Form is the second level's child) and the third level's `items` are not.
    expect(screen.getAllByText('Level two.')).toHaveLength(2)
    expect(error).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledWith(expect.stringContaining('nested more than 2 Results deep'))
  })
})
