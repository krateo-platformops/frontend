// @vitest-environment jsdom
/**
 * A set that is asked for a verification part-way while another dialog of the same control is open: the verification waits until that dialog
 * is over, and then opens, for the person who began the set. A dialog that cannot be opened holds nobody up. REAL hook, REAL set and REAL
 * confirm dialogs; the verification dialog is stood in for, but for the case that asks whether it opens at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type * as FlowModule from '../stepup/stepUpFlow'
import { signIn } from '../stepup/testSupport'
import type * as VerifyModule from '../stepup/verifyConfirm'
import { type WidgetTransport, WidgetTransportProvider } from '../transport/widgetTransport'
import type { RestActionConfirmation } from '../types/Widget'

import { useHandleAction } from './useHandleActions'

const verifying = vi.hoisted(() => ({ asked: [] as unknown[], held: false, real: false }))

vi.mock('antd/es/app/useApp', async () => {
  const antd = await import('antd')
  return { default: () => antd.App.useApp() }
})
vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { PROVENANCE_ENABLED: 'false', SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, params: {} }, isLoading: false }),
}))
vi.mock('../context/RoutesContext', () => ({ useRoutesContext: () => ({ reloadRoutes: vi.fn(), routes: [] }) }))
vi.mock('../stepup/useStepUpGate', () => {
  const credential = { acr: 'gold', expiresAt: Date.now() + 60_000, token: 'verified', username: 'ada' }
  const decided = () => (verifying.held ? { acr: 'gold', credential, kind: 'held' } : { acr: 'gold', kind: 'needed' })
  return {
    useConfiguredStepUpGate: () => ({
      decide: (_method: string, _url: string, asked?: string) => Promise.resolve(asked ? decided() : { kind: 'open' }),
      recheck: (decision: { kind: string }) => (decision.kind === 'open' ? decision : decided()),
      require: () => Promise.resolve(),
    }),
  }
})
vi.mock('../stepup/stepUpFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof FlowModule>()),
  resolveStepUpOffer: () => Promise.resolve({ acrValues: ['gold'], authCodeURL: 'https://idp.example.com/auth', name: 'idp', ok: true, path: '/oidc/stepup' }),
}))
vi.mock('../stepup/verifyConfirm', async (importOriginal) => {
  const actual = await importOriginal<typeof VerifyModule>()
  return {
    ...actual,
    runVerifyingConfirm: (options: Parameters<typeof actual.runVerifyingConfirm>[0]) => {
      verifying.asked.push(options.request)
      if (verifying.real) { return actual.runVerifyingConfirm(options) }
      verifying.held = true
      return Promise.resolve(true)
    },
  }
})

const address = (name: string) => `/call?resource=configmaps&apiVersion=v1&name=${name}&namespace=team-a`
const op = (name: string) => ({ path: address(name), payload: { metadata: { name } }, verb: 'PATCH' as const })
/** A confirmation whose words cannot be read. */
const broken = {
  get title(): string { throw new Error('no words') },
} as unknown as RestActionConfirmation
const Control = () => {
  const { handleActionSet, isActionLoading } = useHandleAction()
  return (
    <>
      <button onClick={() => { void handleActionSet([op('one'), op('two')]) }} type='button'>set</button>
      <button onClick={() => { void handleActionSet([op('other')]) }} type='button'>other</button>
      <button onClick={() => { void handleActionSet([op('other')], undefined, { confirmation: broken }) }} type='button'>broken</button>
      <span data-testid='loading'>{String(isActionLoading)}</span>
    </>
  )
}
const dialogButtons = () => [...document.querySelectorAll<HTMLButtonElement>('.ant-modal-confirm-btns button')]
const answered = (status: number, body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })

beforeEach(() => {
  verifying.asked = []
  verifying.held = false
  verifying.real = false
  localStorage.clear()
  signIn('ada')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The control on a page, and a platform that refuses the write of `two` until it carries the verification. The answer to `one` waits for `answerFirst`. */
const open = () => {
  let answerFirst: () => void = () => undefined
  const first = new Promise<Response>((resolve) => {
    answerFirst = () => { resolve(answered(200, {})) }
  })
  const sent: string[] = []
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const name = url.searchParams.get('name') ?? ''
    if (init?.method !== 'PATCH') { return Promise.resolve(answered(404, {})) }
    sent.push(name)
    if (name === 'one') { return first }
    const verified = new Headers(init.headers).get('Authorization') === 'Bearer verified'
    return Promise.resolve(verified ? answered(200, {}) : answered(403, { message: 'krateo:step-up-required acr=gold capability=c; Changing it', reason: 'Forbidden' }))
  }))
  const transport = {
    fetch: vi.fn(),
    identity: 'signed-in',
    live: false,
    onUnauthorized: vi.fn(),
    session: { getAccessToken: () => 'SESSION', subscribeSse: () => () => undefined },
    writes: true,
  } as unknown as WidgetTransport
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App>
        <WidgetTransportProvider value={transport}>
          <MemoryRouter><Control /></MemoryRouter>
        </WidgetTransportProvider>
      </App>
    </QueryClientProvider>
  )
  return { answerFirst: () => { answerFirst() }, sent }
}
const dialogs = () => document.querySelectorAll('.ant-modal-confirm').length
/** The set is confirmed and its first write is on its way. */
const startSet = async (sent: string[]) => {
  fireEvent.click(screen.getByRole('button', { name: 'set' }))
  await waitFor(() => { expect(dialogButtons().length).toBeGreaterThan(0) })
  fireEvent.click(dialogButtons().at(-1)!)
  await waitFor(() => { expect(sent).toEqual(['one']) })
  // Any dialog that is closing takes its buttons with it; the next one is the other action's.
  await waitFor(() => { expect(dialogs()).toBe(0) }, { timeout: 5000 })
}

it('waits for the open dialog, then opens, and the set goes on', async () => {
  const { answerFirst, sent } = open()
  await startSet(sent)
  fireEvent.click(screen.getByText('other'))
  await waitFor(() => { expect(dialogButtons().length).toBeGreaterThan(0) })

  answerFirst()
  await waitFor(() => { expect(sent).toEqual(['one', 'two']) })
  await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 100) }))
  expect(verifying.asked).toEqual([])
  expect(screen.getByTestId('loading').textContent).toBe('true')

  fireEvent.click(dialogButtons()[0])
  await waitFor(() => { expect(sent).toEqual(['one', 'two', 'two']) })
  expect(verifying.asked).toEqual([expect.objectContaining({ acr: 'gold', applied: 1 })])
})

it('a dialog that cannot be opened gives its turn back: the verification of a set opens after it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const { answerFirst, sent } = open()
  await startSet(sent)
  fireEvent.click(screen.getByText('broken'))
  await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 50) }))
  expect(dialogs()).toBe(0)

  answerFirst()
  await waitFor(() => { expect(sent).toEqual(['one', 'two', 'two']) })
  expect(verifying.asked).toHaveLength(1)
})

it('someone else signs in while it waits: no dialog opens, and the set ends with the message about the person', async () => {
  verifying.real = true
  const { answerFirst, sent } = open()
  await startSet(sent)
  fireEvent.click(screen.getByText('other'))
  await waitFor(() => { expect(dialogButtons().length).toBeGreaterThan(0) })
  answerFirst()
  await waitFor(() => { expect(sent).toEqual(['one', 'two']) })
  await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 50) }))

  signIn('grace')
  fireEvent.click(dialogButtons()[0])
  await waitFor(() => { expect(document.body.textContent).toContain('Step 2 of 2 wasn’t sent: someone else signed in on this browser. 1 step was already done and stays.') })
  expect(document.body.textContent).not.toContain('needs a fresh verification')
  expect(sent).toEqual(['one', 'two'])
})
