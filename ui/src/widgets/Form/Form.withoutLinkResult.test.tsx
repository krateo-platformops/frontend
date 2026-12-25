// @vitest-environment jsdom
/**
 * `checkboxes[].withoutLinkResult`: the Result that stands in place of the form when that checkbox, as it is finally drawn, has no link. Decided once the
 * `publicSource` was read, with the same function that decides the link, for the text a source gives and for the checkbox as written. Neutral names and
 * texts throughout: nothing here knows what the notice is for.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import { INTAKE } from './checkPostFixtures'
import Form, { type FormWidgetData } from './Form'
import { useAnyFormNotOffered } from './resultPhase'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined, warning: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { PUBLIC_POST_PATHS: INTAKE } } }) }))

const CONFIG = `${INTAKE}config`
const POST = `${INTAKE}requests`
const TEXT = 'I have read the notice and I understand how my details are used.'
const NOT_OFFERED = 'Requests can’t be made here at the moment.'

const entry = (over: Record<string, unknown> = {}) => ({ language: 'en', text: TEXT, version: 'v1/en', ...over })
const doc = (...texts: Array<Record<string, unknown>>) => ({ doc: { defaultLanguage: 'en', first: { texts } } })

let config: Record<string, unknown> = {}
let delay: Promise<void> | undefined
const fetchMock = vi.fn((_url: string, init?: RequestInit): Promise<Response> => {
  if (init?.method === 'POST') { return Promise.resolve(new Response('{}', { status: 202 })) }
  const answer = () => new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' }, status: 200 })
  return delay ? delay.then(answer) : Promise.resolve(answer())
})

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  config = {}
  delay = undefined
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await setLocale('en')
})

const RESULT = { status: 'info', title: NOT_OFFERED } as const
const SCHEMA = JSON.stringify({
  properties: { agree: { title: 'The written sentence', type: 'boolean' }, name: { title: 'Name', type: 'string' } },
  required: ['name', 'agree'],
  type: 'object',
})
const PICK = { block: 'doc', fallbackLanguage: 'defaultLanguage', from: 'first.texts', name: 'first' }

/** The checkbox: its text from the source, the notice's address from the chosen entry (`noticeUrl`), else the form's own `href`. */
const withSource = (over: Record<string, unknown> = {}, sourceLink: Record<string, unknown> = { from: 'noticeUrl', text: 'Read the notice' }): FormWidgetData => ({
  checkboxes: [{ fromPick: 'first', name: 'agree', sourceLink, withoutLinkResult: RESULT, ...over }],
  publicSource: { path: CONFIG },
  sourcePicks: [PICK],
  stringSchema: SCHEMA,
  submitPost: { path: POST },
} as unknown as FormWidgetData)

/** The checkbox as written (no source block): its own `link`, the one a label carries. */
const written = (link?: Record<string, unknown>): FormWidgetData => ({
  checkboxes: [{ fromPick: 'first', name: 'agree', withoutLinkResult: RESULT, ...(link ? { link } : {}) }],
  publicSource: { path: CONFIG },
  sourcePicks: [PICK],
  stringSchema: SCHEMA,
  submitPost: { path: POST },
} as unknown as FormWidgetData)

const renderForm = (widgetData: FormWidgetData) => render(
  <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [INTAKE] })}>
    <Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />
  </WidgetTransportProvider>,
)

const Probe = () => <span data-testid='not-offered'>{String(useAnyFormNotOffered())}</span>
const formIsThere = () => screen.queryAllByRole('checkbox').length > 0
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })
const settle = () => act(async () => { await wait(20) })

describe('the service gives the text', () => {
  it('with an https address from the chosen entry the form is drawn, with its link', async () => {
    config = doc(entry({ noticeUrl: 'https://notice.example/en' }))
    renderForm(withSource())
    expect(await screen.findByRole('checkbox', { name: new RegExp(TEXT) })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Read the notice' }).getAttribute('href')).toBe('https://notice.example/en')
    expect(screen.queryByText(NOT_OFFERED)).toBeNull()
  })

  it('with no address from the entry and none of the form\'s own, the Result stands in place of the form: no field, no button, one sentence', async () => {
    config = doc(entry())
    renderForm(withSource())
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
    expect(formIsThere()).toBe(false)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /Submit|Invia/ })).toBeNull()
    // announced like the Result of a sent form
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('the form\'s own https `href` is the address when the entry gives none', async () => {
    config = doc(entry())
    renderForm(withSource({}, { from: 'noticeUrl', href: 'https://own.example/notice', text: 'Read the notice' }))
    expect(await screen.findByRole('checkbox', { name: new RegExp(TEXT) })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Read the notice' }).getAttribute('href')).toBe('https://own.example/notice')
  })

  it('an address that is not https is no address: the Result stands in place of the form', async () => {
    config = doc(entry({ noticeUrl: 'http://notice.example/en' }))
    renderForm(withSource())
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
    expect(formIsThere()).toBe(false)
  })

  it('the address of the entry that is DRAWN decides: Italian text without an address, English one with, viewed in Italian', async () => {
    await setLocale('it')
    config = doc(entry({ noticeUrl: 'https://notice.example/en' }), entry({ language: 'it', text: 'Ho letto l’avviso.', version: 'v1/it' }))
    renderForm(withSource())
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
  })
})

describe('the checkbox as written (the service sends no text for it)', () => {
  it('with its own link the form is drawn', async () => {
    config = { other: {} }
    renderForm(written({ href: '/notice', text: 'notice' }))
    await settle()
    expect(formIsThere()).toBe(true)
    expect(screen.queryByText(NOT_OFFERED)).toBeNull()
  })

  it('with no link the Result stands in place of the form', async () => {
    config = { other: {} }
    renderForm(written())
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
    expect(formIsThere()).toBe(false)
  })

  it('a link with an address but no words is no link either', async () => {
    config = { other: {} }
    renderForm(written({ href: '/notice' }))
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
  })
})

describe('nothing is decided before the source was read, or when it could not be', () => {
  it('while the source is loading the form is as it is without it, and the Result comes with the answer', async () => {
    let release: () => void = () => undefined
    delay = new Promise<void>((resolve) => { release = resolve })
    config = doc(entry())
    renderForm(withSource())
    await settle()
    expect(screen.queryByText(NOT_OFFERED)).toBeNull()
    expect(formIsThere()).toBe(true)
    release()
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
  })

  it('a source that cannot be read keeps its reason and Try again, and no Result; the answer that follows decides', async () => {
    const state = { up: false }
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => (init?.method === 'POST' || !state.up
      ? Promise.resolve(new Response(null, { status: 404 }))
      : Promise.resolve(new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' }, status: 200 }))))
    config = doc(entry())
    renderForm(withSource())
    expect(await screen.findByText(/isn’t answering/)).toBeTruthy()
    expect(screen.queryByText(NOT_OFFERED)).toBeNull()
    state.up = true
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
  })
})

describe('what the field leaves alone', () => {
  it('a checkbox without `withoutLinkResult` and with no link is drawn as it always was', async () => {
    config = doc(entry())
    renderForm(withSource({ withoutLinkResult: undefined }))
    expect(await screen.findByRole('checkbox', { name: new RegExp(TEXT) })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('the Result is what the CR wrote, with its subtitle and icon like any other Result', async () => {
    config = doc(entry())
    renderForm(withSource({ withoutLinkResult: { icon: 'fa-circle-info', status: 'info', subtitle: 'Come back later.', title: NOT_OFFERED } }))
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
    expect(screen.getByText('Come back later.')).toBeTruthy()
  })
})

describe('the page learns that the form is not offered', () => {
  it('says so while the Result stands in place of the form, and not while the form is drawn', async () => {
    config = doc(entry({ noticeUrl: 'https://notice.example/en' }))
    const drawn = render(<><Probe /></>)
    drawn.unmount()
    renderForm(withSource())
    expect(await screen.findByRole('checkbox', { name: new RegExp(TEXT) })).toBeTruthy()
    cleanup()
    config = doc(entry())
    const { container } = render(<Probe />)
    expect(container.textContent).toBe('false')
    renderForm(withSource())
    expect(await screen.findByText(NOT_OFFERED)).toBeTruthy()
    expect(screen.getAllByTestId('not-offered')[0].textContent).toBe('true')
  })
})
