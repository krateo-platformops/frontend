// @vitest-environment jsdom
/**
 * `submitPost.bodyViewerLanguage`: the language the page is shown in goes with the request only when the source lists it, in the list's
 * own spelling. A service that does not list it never gets the key, because one that does not know the key refuses the whole request.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import { listedLanguage } from '../../utils/sourcePick'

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

/** What the service's configuration answers, and what it answers to each request, in order (then 202). */
let config: { body: unknown; status: number } = { body: {}, status: 200 }
let answers: number[] = []
let reads = 0
let posts: Array<Record<string, unknown>> = []

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  config = { body: {}, status: 200 }
  answers = []
  reads = 0
  posts = []
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts.push(JSON.parse(init.body as string) as Record<string, unknown>)
      return Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' }, status: answers.shift() ?? 202 }))
    }
    reads += 1
    return Promise.resolve(new Response(JSON.stringify(config.body), { headers: { 'Content-Type': 'application/json' }, status: config.status }))
  }))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await setLocale('en')
})

const WIDGET: FormWidgetData = {
  publicSource: { path: CONFIG },
  stringSchema: JSON.stringify({ properties: { name: { title: 'Name', type: 'string' } }, type: 'object' }),
  submitPost: {
    bodyViewerLanguage: { key: 'language', whenListedIn: 'languages' },
    path: POST,
    responses: [
      { alert: { title: 'Not accepted', type: 'warning' }, when: { status: [400] } },
      { result: { status: 'info', title: 'Sent' }, when: { status: [202] } },
    ],
  },
}
const settle = () => act(async () => {
  await new Promise((resolve) => { setTimeout(resolve, 0) })
})
const open = async (widgetData: FormWidgetData = WIDGET) => {
  render(
    <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [INTAKE] })}>
      <Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />
    </WidgetTransportProvider>,
  )
  await settle()
}
const send = async () => {
  const before = posts.length
  fireEvent.click(screen.getByRole('button', { name: /^(Submit|Invia)/ }))
  await waitFor(() => { expect(posts).toHaveLength(before + 1) })
  await settle()
}
const typeName = (value: string) => { fireEvent.change(screen.getByRole('textbox'), { target: { value } }) }

describe('submitPost.bodyViewerLanguage', () => {
  it.each([
    ['a service that lists no languages', { body: { resendEnabled: true }, status: 200 }],
    ['a list without the visitor\'s language', { body: { languages: ['en', 'fr'] }, status: 200 }],
    ['an empty list', { body: { languages: [] }, status: 200 }],
    ['something that is not a list', { body: { languages: 'it' }, status: 200 }],
    ['a configuration that cannot be read', { body: { languages: ['it'] }, status: 503 }],
  ])('%s: the key is left out', async (_name, answer) => {
    config = answer
    await setLocale('it')
    await open()
    typeName('Jane')
    await send()
    expect(posts).toEqual([{ name: 'Jane' }])
  })

  it.each([['it', ['en', 'it']], ['it-IT', ['en', 'it-IT']], ['it', ['it-CH', 'it']]])('the language shown is sent as the service spells it: %s of %j', async (sent, languages) => {
    config = { body: { languages }, status: 200 }
    await setLocale('it')
    await open()
    typeName('Jane')
    await send()
    expect(posts).toEqual([{ language: sent, name: 'Jane' }])
  })

  it('is the language shown when the form is sent, not the one it was opened in', async () => {
    config = { body: { languages: ['en', 'it'] }, status: 200 }
    await open()
    typeName('Jane')
    await act(async () => { await setLocale('it') })
    await send()
    expect(posts.at(-1)).toEqual({ language: 'it', name: 'Jane' })
  })

  it('after a 400 the source is read again: nothing is sent by itself, what was typed stays, and the next press fits the service', async () => {
    config = { body: { languages: ['en'] }, status: 200 }
    answers = [400]
    await open()
    typeName('Jane')
    expect(reads).toBe(1)
    config = { body: {}, status: 200 }
    await send()
    await waitFor(() => { expect(reads).toBe(2) })
    await settle()
    expect(posts).toEqual([{ language: 'en', name: 'Jane' }])
    expect(screen.getByText('Not accepted')).toBeTruthy()
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Jane')
    await send()
    expect(posts).toHaveLength(2)
    expect(posts[1]).toEqual({ name: 'Jane' })
  })

  it('a 400 to a request without the key reads nothing again', async () => {
    answers = [400]
    await open()
    typeName('Jane')
    await send()
    expect(reads).toBe(1)
  })

  it('a form without it reads no source for it and sends no key', async () => {
    config = { body: { languages: ['en'] }, status: 200 }
    await open({ ...WIDGET, submitPost: { path: POST } })
    typeName('Jane')
    await send()
    expect(reads).toBe(0)
    expect(posts).toEqual([{ name: 'Jane' }])
  })
})

describe('listedLanguage', () => {
  it('the same tag wins over an earlier one of the same language', () => {
    expect(listedLanguage(['it-CH', 'IT'], 'it')).toBe('IT')
    expect(listedLanguage(['it_IT'], 'it')).toBe('it_IT')
    expect(listedLanguage([1, null, ''], 'it')).toBeUndefined()
  })
})
