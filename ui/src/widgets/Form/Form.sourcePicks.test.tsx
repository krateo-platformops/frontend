// @vitest-environment jsdom
/**
 * `sourcePicks` with `checkboxes[].fromPick`, `submitPost.bodyFromPicks` and `responses[].changedSource`: a Form whose checkboxes draw
 * a text the page's public source holds in several languages. Neutral names and texts throughout: nothing here knows what the texts are for.
 *
 * FIRST, the rule that matters most: while the source has no `doc` block, the form is exactly what it was written as, and no new key is sent.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import { INTAKE } from './checkPostFixtures'
import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined, warning: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { PUBLIC_POST_PATHS: INTAKE } } }) }))

const CONFIG = `${INTAKE}config`
const POST = `${INTAKE}requests`
const SHORT_FIRST = 'I have read the notice and I understand how my details are used.'
const SHORT_SECOND = 'Yes, send me the news by email, at most once a month.'
const LONG = `${'A long sentence that goes on. '.repeat(15)}\n\nA second paragraph.`

const block = (over: Record<string, unknown> = {}) => ({
  doc: {
    defaultLanguage: 'en',
    first: { texts: [{ language: 'en', text: SHORT_FIRST, version: 'v1/en' }, { language: 'it', text: 'Ho letto l’avviso e capisco come sono usati i miei dati.', version: 'v1/it' }] },
    second: { texts: [{ language: 'en', text: SHORT_SECOND, version: 'v1/en' }] },
    ...over,
  },
})

let config: Record<string, unknown> = {}
const calls = { get: 0, posts: [] as Array<Record<string, unknown>>, urls: [] as string[] }
let postAnswers: Array<{ body: unknown; status: number }> = []

const serviceAnswers = (url: string, init?: RequestInit): Promise<Response> => {
  calls.urls.push(url)
  if (!init?.method || init.method === 'GET') {
    calls.get += 1
    return Promise.resolve(new Response(JSON.stringify(config), { headers: { 'Content-Type': 'application/json' }, status: 200 }))
  }
  calls.posts.push(JSON.parse(init.body as string) as Record<string, unknown>)
  const next = postAnswers.shift() ?? { body: { status: 'received' }, status: 202 }
  return Promise.resolve(new Response(JSON.stringify(next.body), { headers: { 'Content-Type': 'application/json' }, status: next.status }))
}
const fetchMock = vi.fn(serviceAnswers)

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
  calls.get = 0
  calls.posts = []
  calls.urls = []
  postAnswers = []
  fetchMock.mockReset()
  fetchMock.mockImplementation(serviceAnswers)
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await setLocale('en')
})

const WIDGET: FormWidgetData = {
  checkboxes: [
    { fromPick: 'first', link: { href: '/notice', text: 'privacy notice' }, name: 'agree', requiredMessage: 'Please tick this.' },
    { fromPick: 'second', hideOptionalMark: true, name: 'updates' },
  ],
  publicSource: { path: CONFIG },
  requiredMark: 'optional',
  sourcePicks: [
    { block: 'doc', fallbackLanguage: 'defaultLanguage', from: 'first.texts', name: 'first' },
    { block: 'doc', fallbackLanguage: 'defaultLanguage', from: 'second.texts', name: 'second' },
  ],
  stringSchema: JSON.stringify({
    properties: {
      agree: { title: 'The written first sentence', type: 'boolean' },
      name: { title: 'Name', type: 'string' },
      updates: { title: 'The written second sentence', type: 'boolean' },
    },
    required: ['name', 'agree'],
    type: 'object',
  }),
  submitPost: {
    bodyFromPicks: [
      { field: 'version', key: 'firstVersion', pick: 'first' },
      { field: 'version', key: 'secondVersion', onlyWhenChecked: 'updates', pick: 'second' },
    ],
    otherwise: { alert: { description: 'Try again later.', title: 'Not sent', type: 'error' } },
    path: POST,
    responses: [
      { changedSource: { alert: { title: 'The text changed.', type: 'warning' }, fieldMap: { firstVersion: 'agree', secondVersion: 'updates' }, fieldMessage: 'Confirm the new text', namesFrom: 'fields' }, when: { bodyField: 'code', equals: ['TextChanged'], status: [409] } },
      { result: { status: 'info', title: 'Sent' }, when: { status: [202] } },
    ],
  },
}

const renderForm = (widgetData: FormWidgetData = WIDGET) => render(
  <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [INTAKE] })}>
    <Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />
  </WidgetTransportProvider>,
)

/** A checkbox's accessible name also carries its required mark, so a name is matched as a phrase. */
const phrase = (name: string | RegExp): RegExp => (typeof name === 'string' ? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : name)
const box = (name: string | RegExp): HTMLInputElement => screen.getByRole<HTMLInputElement>('checkbox', { name: phrase(name) })
const findBox = (name: string | RegExp): Promise<HTMLInputElement> => screen.findByRole<HTMLInputElement>('checkbox', { name: phrase(name) })
const typeName = (value: string) => { fireEvent.change(screen.getByRole('textbox'), { target: { value } }) }
const send = () => { fireEvent.click(screen.getByRole('button', { name: /^(Submit|Invia)/ })) }
const lastPost = () => calls.posts[calls.posts.length - 1]

describe('without the block in the source, the form is exactly what it was written as', () => {
  it('draws the written labels and sends no key of its own, whatever else the source holds', async () => {
    config = { other: { first: { texts: [{ language: 'en', text: 'not ours', version: 'x/en' }] } }, resendEnabled: true }
    renderForm()
    await waitFor(() => { expect(calls.get).toBe(1) })
    expect(box('The written first sentence')).toBeTruthy()
    expect(box(/The written second sentence/)).toBeTruthy()
    typeName('Jane')
    fireEvent.click(box('The written first sentence'))
    fireEvent.click(box(/The written second sentence/))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, name: 'Jane', updates: true })
  })

  it('a form with no `sourcePicks` reads nothing from its source for them', async () => {
    renderForm({ ...WIDGET, checkboxes: [{ name: 'agree' }], sourcePicks: undefined, submitPost: { path: POST } })
    await act(async () => { await Promise.resolve() })
    expect(calls.get).toBe(0)
  })
})

const sourceDown = () => {
  const state = { up: false }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    calls.urls.push(url)
    if (init?.method === 'POST') { return Promise.resolve(new Response('{}', { status: 202 })) }
    return state.up ? serviceAnswers(url, init) : Promise.resolve(new Response(null, { status: 404 }))
  })
  return state
}
const REASON = /isn’t answering/

describe('a source that cannot be read', () => {
  it('draws no tick and no sentence of the written labels, says why in plain text, and Try again brings the ticks back with what was typed', async () => {
    config = block()
    const service = sourceDown()
    renderForm()
    expect(await screen.findByText(REASON)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText(/The written first sentence/)).toBeNull()
    // one way to ask again, in the notice: not a second one beside the greyed Submit
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1)
    typeName('Jane')
    service.up = true
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect((await findBox(SHORT_FIRST)).checked).toBe(false)
    expect(screen.queryByText(REASON)).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
  })

  it('a form with a declared source whose block is missing is still exactly as written (the source answered)', async () => {
    config = { other: {} }
    renderForm()
    await waitFor(() => { expect(calls.get).toBe(1) })
    expect(box('The written first sentence')).toBeTruthy()
    expect(screen.queryByText(REASON)).toBeNull()
  })

  it('with `submitNeedsSource` the form also cannot be sent, and the greyed button carries the reason too', async () => {
    sourceDown()
    renderForm({ ...WIDGET, submitNeedsSource: true })
    const submit = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Submit|Invia)/ })
    await waitFor(() => { expect(submit().disabled).toBe(true) })
    // The reason sits in the tooltip of the wrapper a disabled button gets: open it the way a keyboard does.
    const wrapper = submit().closest('[tabindex="0"]')
    expect(wrapper).not.toBeNull()
    fireEvent.focus(wrapper as HTMLElement)
    expect((await screen.findAllByText(REASON)).length).toBeGreaterThanOrEqual(2)
    expect(calls.posts).toHaveLength(0)
  })
})

/** What the service at /config can answer when it is not the service this form was written for (or not there at all). */
const answerConfig = (make: () => Response) => {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    calls.urls.push(url)
    if (init?.method === 'POST') {
      calls.posts.push(JSON.parse(init.body as string) as Record<string, unknown>)
      return Promise.resolve(new Response('{}', { status: 202 }))
    }
    calls.get += 1
    return Promise.resolve(make())
  })
}
const submitButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Submit|Invia)/ })
const later = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })
const NEEDS = { ...WIDGET, submitNeedsSource: true } as FormWidgetData

describe('what the form does with the answers of its source that are not the texts', () => {
  it('a 200 with a web page instead of JSON (the route does not exist): the same as a service that does not answer, nothing can be sent', async () => {
    answerConfig(() => new Response('<!doctype html><html><body>start page</body></html>', { headers: { 'Content-Type': 'text/html' }, status: 200 }))
    renderForm(NEEDS)
    expect(await screen.findByText(REASON)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1)
    typeName('Jane')
    expect(submitButton().disabled).toBe(true)
    send()
    await act(async () => { await Promise.resolve() })
    expect(calls.posts).toHaveLength(0)
  })

  it('the same holds when the form does not ask for the service as such: no tick drawn means no send', async () => {
    answerConfig(() => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' }, status: 200 }))
    renderForm()
    expect(await screen.findByText(REASON)).toBeTruthy()
    typeName('Jane')
    expect(submitButton().disabled).toBe(true)
  })

  it('a 429 on a form that does not ask for the service as such: no tick is drawn, so Submit is disabled, a click and the Enter key send nothing, and nothing is read again', async () => {
    answerConfig(() => new Response(null, { headers: { 'Retry-After': '60' }, status: 429 }))
    renderForm()
    expect(await screen.findByText(/The service is busy right now/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    typeName('Jane')
    expect(submitButton().disabled).toBe(true)
    send()
    fireEvent.submit(screen.getByRole('textbox').closest('form') as HTMLFormElement)
    await act(async () => { await later(30) })
    expect(calls.posts).toHaveLength(0)
    expect(calls.get).toBe(1)
  })

  it('a 404 (the service was not told its lifetime) is the same: no tick, no send, one Try again', async () => {
    answerConfig(() => new Response(null, { status: 404 }))
    renderForm(NEEDS)
    expect(await screen.findByText(REASON)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1)
    typeName('Jane')
    expect(submitButton().disabled).toBe(true)
    expect(calls.posts).toHaveLength(0)
  })

  it('a valid answer with no `consent` block (versions off, or a service before them): the texts written in the page stand, and no version is sent', async () => {
    config = { resendEnabled: true }
    renderForm(NEEDS)
    await waitFor(() => { expect(calls.get).toBe(1) })
    expect(box('The written first sentence')).toBeTruthy()
    expect(screen.queryByText(REASON)).toBeNull()
    typeName('Jane')
    fireEvent.click(box('The written first sentence'))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, name: 'Jane' })
  })

  it('a 429: its own quiet sentence (busy, not absent), what was typed stays, nothing is sent, nothing asks again by itself, and the person can ask again', async () => {
    let busy = true
    answerConfig(() => (busy ? new Response(null, { headers: { 'Retry-After': '30' }, status: 429 }) : new Response(JSON.stringify(block()), { headers: { 'Content-Type': 'application/json' }, status: 200 })))
    renderForm(NEEDS)
    expect(await screen.findByText(/The service is busy right now/)).toBeTruthy()
    expect(screen.queryByText(REASON)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    typeName('Jane')
    expect(submitButton().disabled).toBe(true)
    // no automatic new read: not when the window gets the focus, not when the connection comes back
    fireEvent.focus(window)
    window.dispatchEvent(new Event('online'))
    await act(async () => { await later(30) })
    expect(calls.get).toBe(1)
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
    busy = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect((await findBox(SHORT_FIRST)).checked).toBe(false)
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
  })
  it('the service answers first and stops answering later (the person comes back to the tab): the texts already shown and the ticks already set stay, and the send carries the versions that were shown', async () => {
    config = block()
    renderForm(NEEDS)
    const first = await findBox(SHORT_FIRST)
    typeName('Jane')
    fireEvent.click(first)
    expect(calls.get).toBe(1)
    // from now on the service answers a web page, then nothing at all
    answerConfig(() => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' }, status: 200 }))
    fireEvent.focus(window)
    window.dispatchEvent(new Event('online'))
    await act(async () => { await later(30) })
    expect(calls.get).toBe(1)
    expect(screen.queryByText(REASON)).toBeNull()
    expect(box(SHORT_FIRST).checked).toBe(true)
    expect(submitButton().disabled).toBe(false)
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, firstVersion: 'v1/en', name: 'Jane' })
  })
})

describe('the link that goes with a picked text', () => {
  const LINK_TEXT = 'Read the privacy notice'
  const withLink = (sourceLink: Record<string, unknown>): FormWidgetData => ({
    ...WIDGET,
    checkboxes: [{ fromPick: 'first', name: 'agree', sourceLink }, ...(WIDGET.checkboxes ?? []).slice(1)] as FormWidgetData['checkboxes'],
  })
  const texts = (extra: Record<string, Record<string, string>>) => block({
    first: { texts: [
      { language: 'en', text: SHORT_FIRST, version: 'v1/en', ...(extra.en ?? {}) },
      { language: 'it', text: 'Ho letto l’avviso e capisco come sono usati i miei dati.', version: 'v1/it', ...(extra.it ?? {}) },
    ] },
  })
  const href = async () => (await screen.findByRole('link', { name: LINK_TEXT })).getAttribute('href')

  it('the address of the entry wins over the one written in the page', async () => {
    config = texts({ en: { noticeUrl: 'https://svc.example/en' } })
    renderForm(withLink({ from: 'noticeUrl', href: 'https://chart.example/notice', text: LINK_TEXT }))
    expect(await href()).toBe('https://svc.example/en')
  })

  it('an entry with no address uses the one written in the page', async () => {
    config = texts({})
    renderForm(withLink({ from: 'noticeUrl', href: 'https://chart.example/notice', text: LINK_TEXT }))
    expect(await href()).toBe('https://chart.example/notice')
  })

  it('an address only on the entry is enough, and none anywhere draws no link', async () => {
    config = texts({ en: { noticeUrl: 'https://svc.example/en' } })
    const { unmount } = renderForm(withLink({ from: 'noticeUrl', text: LINK_TEXT }))
    expect(await href()).toBe('https://svc.example/en')
    unmount()
    config = texts({})
    renderForm(withLink({ from: 'noticeUrl', text: LINK_TEXT }))
    await findBox(SHORT_FIRST)
    expect(screen.queryByRole('link', { name: LINK_TEXT })).toBeNull()
  })

  it('an address that is not https draws no link, not even the one written in the page', async () => {
    config = texts({ en: { noticeUrl: 'http://svc.example/en' } })
    renderForm(withLink({ from: 'noticeUrl', href: 'https://chart.example/notice', text: LINK_TEXT }))
    await findBox(SHORT_FIRST)
    expect(screen.queryByRole('link', { name: LINK_TEXT })).toBeNull()
  })

  it('text and address come from the same entry, also when the text is the default language\'s', async () => {
    await setLocale('it')
    config = block({ first: { texts: [{ language: 'en', noticeUrl: 'https://svc.example/en', text: SHORT_FIRST, version: 'v1/en' }] } })
    renderForm(withLink({ from: 'noticeUrl', text: LINK_TEXT }))
    await findBox(SHORT_FIRST)
    expect(await href()).toBe('https://svc.example/en')
  })
})

describe('a text from the source', () => {
  it('a short text IS the checkbox label, in the viewer\'s language, and nothing else is drawn for it', async () => {
    config = block()
    const { container } = renderForm()
    expect(await findBox(SHORT_FIRST)).toBeTruthy()
    expect(box(/Yes, send me the news/)).toBeTruthy()
    expect(container.querySelector('[role="region"]')).toBeNull()
  })

  it('the link to the notice stands on its own line under the text, not inside the sentence, and the written link stays inline when nothing is picked', async () => {
    config = block()
    renderForm()
    const tick = await findBox(SHORT_FIRST)
    const link = screen.getByRole('link', { name: 'privacy notice' })
    expect(link.closest('label')).toBeNull()
    expect(link.getAttribute('href')).toBe('/notice')
    expect(tick.closest('.ant-form-item')?.contains(link)).toBe(true)
  })

  it('takes the Italian text on the Italian page, else the block default, and says when it fell back', async () => {
    await setLocale('it')
    config = block()
    renderForm()
    expect(await findBox('Ho letto l’avviso e capisco come sono usati i miei dati.')).toBeTruthy()
    // The second text has no Italian entry: the default (English) is drawn, in its own language, with the small line.
    const second = await findBox(/Yes, send me the news/)
    expect(second.closest('label')?.querySelector('[lang="en"]')?.textContent).toContain('Yes, send me the news')
    expect(screen.getByText('Questo testo è disponibile solo in inglese.')).toBeTruthy()
  })

  it('a LONG text (over 300 characters, or with a line break) stands open above the box in a labelled, focusable region the box is described by', async () => {
    config = block({ first: { texts: [{ language: 'en', text: LONG, version: 'v1/en' }] } })
    renderForm()
    const region = await screen.findByRole('region', { name: 'Text to confirm' })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.getAttribute('lang')).toBe('en')
    expect(region.querySelectorAll('p')).toHaveLength(2)
    expect(region.textContent).toContain('A second paragraph.')
    const tick = box('I confirm the text above.')
    expect((tick.getAttribute('aria-describedby') ?? '').split(' ')[0]).toBe(region.id)
    // Read first: the region comes before the box in the document.
    expect(region.compareDocumentPosition(tick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /The written first sentence/ })).toBeNull()
  })

  it('a text that is only one line break over the limit is long, one at the limit is short', async () => {
    config = block({ first: { texts: [{ language: 'en', text: `${'a'.repeat(299)}\nb`, version: 'v1/en' }] }, second: { texts: [{ language: 'en', text: 'a'.repeat(300), version: 'v1/en' }] } })
    renderForm()
    expect(await screen.findByRole('region', { name: 'Text to confirm' })).toBeTruthy()
    expect(screen.getAllByRole('region')).toHaveLength(1)
  })

  it('draws the text as plain text, never as markup', async () => {
    config = block({ first: { texts: [{ language: 'en', text: '<img src=x onerror=alert(1)> & <b>bold</b>', version: 'v1/en' }] } })
    const { container } = renderForm()
    expect(await findBox(/<b>bold<\/b>/)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('b')).toBeNull()
  })

  it('leaves the thing out of the form when the block is there but has no list for it (not offered), with nothing sent for it', async () => {
    config = { doc: { defaultLanguage: 'en', first: { texts: [{ language: 'en', text: SHORT_FIRST, version: 'v1/en' }] } } }
    renderForm()
    await findBox(SHORT_FIRST)
    expect(screen.queryByRole('checkbox', { name: phrase(/Yes, send me|written second/) })).toBeNull()
    typeName('Jane')
    fireEvent.click(box(SHORT_FIRST))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, firstVersion: 'v1/en', name: 'Jane' })
  })
})

describe('what is sent', () => {
  it('the body without a yes to the second tick is exactly the fields and the first version: no second tick, no second version', async () => {
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, firstVersion: 'v1/en', name: 'Jane' })
  })

  it('the body with a yes to the second tick carries that tick and its version, and nothing else is added', async () => {
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    fireEvent.click(box(/Yes, send me the news/))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toEqual({ agree: true, firstVersion: 'v1/en', name: 'Jane', secondVersion: 'v1/en', updates: true })
  })

  it('sends the version of the fallback text when that is what was drawn', async () => {
    await setLocale('it')
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(/Ho letto l’avviso/))
    fireEvent.click(box(/Yes, send me the news/))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(1) })
    expect(lastPost()).toMatchObject({ firstVersion: 'v1/it', secondVersion: 'v1/en' })
  })
})

describe('a tick belongs to the text it was given for', () => {
  it('a box ticked while the source was still loading is unticked when the text arrives', async () => {
    let arrive: (response: Response) => void = () => undefined
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { arrive = resolve }))
    renderForm()
    const written = await findBox('The written first sentence')
    fireEvent.click(written)
    expect(written.checked).toBe(true)
    await act(async () => {
      arrive(new Response(JSON.stringify(block()), { headers: { 'Content-Type': 'application/json' }, status: 200 }))
      await Promise.resolve()
    })
    expect((await findBox(SHORT_FIRST)).checked).toBe(false)
  })
})

describe('the text changed while the person was typing (a 409 that names it)', () => {
  const changedBody = { code: 'TextChanged', fields: ['firstVersion'] }

  it('unticks exactly the named box, keeps every typed value and the other tick, reads the source again, draws the new text and sends its version next', async () => {
    config = block()
    const { container } = renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    fireEvent.click(box(/Yes, send me the news/))
    postAnswers = [{ body: changedBody, status: 409 }]
    // The service moved on to a new version of the first text before the answer.
    config = block({ first: { texts: [{ language: 'en', text: 'The new text of the first sentence.', version: 'v2/en' }] } })
    send()
    expect(await findBox('The new text of the first sentence.')).toBeTruthy()
    // typed values survive
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
    // exactly the named box is unticked, the other is kept
    expect((box('The new text of the first sentence.')).checked).toBe(false)
    expect(box(/Yes, send me the news/).checked).toBe(true)
    expect(screen.getByText('The text changed.')).toBeTruthy()
    // antd draws a field's message after its own short animation.
    expect(await screen.findByText('Confirm the new text')).toBeTruthy()
    // the tick, the link and the line that asks for a new yes stand together in one mark
    const mark = container.querySelector('.ant-form-item-has-warning')
    expect(mark?.contains(box('The new text of the first sentence.'))).toBe(true)
    expect(mark?.textContent).toContain('privacy notice')
    expect(mark?.textContent).toContain('Confirm the new text')
    expect(calls.get).toBe(2)
    // the next send carries the version that is drawn now
    fireEvent.click(box('The new text of the first sentence.'))
    send()
    await waitFor(() => { expect(calls.posts).toHaveLength(2) })
    expect(lastPost()).toMatchObject({ firstVersion: 'v2/en', name: 'Jane', secondVersion: 'v1/en' })
  })

  it('names both when both changed, and a name that is no field of the form is ignored', async () => {
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    fireEvent.click(box(/Yes, send me the news/))
    postAnswers = [{ body: { code: 'TextChanged', fields: ['firstVersion', 'secondVersion', 'somethingElse'] }, status: 409 }]
    send()
    await waitFor(() => { expect(calls.get).toBe(2) })
    await waitFor(() => { expect(box(SHORT_FIRST).checked).toBe(false) })
    expect(box(/Yes, send me the news/).checked).toBe(false)
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
  })

  it('decides by the code and the names only: another code is the form\'s ordinary failure and unticks nothing', async () => {
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    postAnswers = [{ body: { code: 'SomethingElse', error: 'TextChanged', fields: ['firstVersion'] }, status: 409 }]
    send()
    expect(await screen.findByText('Not sent')).toBeTruthy()
    expect(box(SHORT_FIRST).checked).toBe(true)
    expect(calls.get).toBe(1)
  })

  it('a newsletter that is gone after the read again leaves its question without a message', async () => {
    config = block()
    renderForm()
    typeName('Jane')
    fireEvent.click(await findBox(SHORT_FIRST))
    postAnswers = [{ body: changedBody, status: 409 }]
    config = { doc: { defaultLanguage: 'en', first: { texts: [{ language: 'en', text: 'The new text.', version: 'v2/en' }] } } }
    send()
    await findBox('The new text.')
    expect(screen.queryByRole('checkbox', { name: phrase(/Yes, send me the news/) })).toBeNull()
  })
})
