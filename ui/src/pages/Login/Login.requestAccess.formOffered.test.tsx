// @vitest-environment jsdom
/**
 * The "Request an account" link follows the FORM it leads to: the page is served, but its form stands down in the browser when the tick has no
 * link to its notice (`withoutLinkResult`), so a link to it would end at "Requests for an account can't be made here". The sign-in page asks the
 * same parts the page reads, with no credential, and only a clear "not offered" hides the link.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Config } from '../../context/ConfigContext'

import Login from './Login'

const branding = vi.hoisted(() => ({ login: undefined as Config['login'], paths: '/request-access/api/v1/' }))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { AUTHN_API_BASE_URL: 'http://authn.test', PUBLIC_POST_PATHS: branding.paths, SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, login: branding.login, params: { PUBLIC_NAMESPACE: 'krateo-public' } },
    isLoading: false,
  }),
}))

const LINK = /^Request an account$/
const SOURCE = '/request-access/api/v1/config'
const NOTICE = 'https://example.com/notice'

const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=krateo-public`
const widget = (widgetData: object, ...refs: string[][]) => ({
  status: { resourcesRefs: { items: refs.map(([resource, name]) => ({ allowed: true, id: name, path: call(resource, name), verb: 'GET' })) }, widgetData },
})

const form = (href?: string) => widget({
  checkboxes: [
    {
      fromPick: 'processing',
      name: 'consentProcessing',
      sourceLink: { from: 'noticeUrl', text: 'Read the privacy notice', ...(href ? { href } : {}) },
      withoutLinkResult: { status: 'info', title: 'Requests for an account can’t be made here at the moment.' },
      ...(href ? { link: { href, text: 'privacy notice' } } : {}),
    },
    { fromPick: 'newsletter', name: 'consentNewsletter' },
  ],
  publicSource: { path: SOURCE },
  sourcePicks: [{ block: 'consent', fallbackLanguage: 'defaultLanguage', from: 'processing.texts', name: 'processing' }],
})
const source = (noticeUrl?: string) => ({ consent: { defaultLanguage: 'en', processing: { texts: [{ language: 'en', text: 'I have read the notice.', version: '1', ...(noticeUrl ? { noticeUrl } : {}) }] } } })

interface Install { config?: unknown; configStatus?: number; formStatus?: number; href?: string }

const install = ({ config = source(), configStatus = 200, formStatus = 200, href }: Install) => {
  const answers: Record<string, () => Response> = {
    [`http://snowplow.test${call('cards', 'request-access-card')}`]: () => new Response(JSON.stringify(widget({}, ['forms', 'request-access'], ['markdowns', 'sign-in']))),
    [`http://snowplow.test${call('forms', 'request-access')}`]: () => new Response(JSON.stringify(form(href)), { status: formStatus }),
    [SOURCE]: () => new Response(JSON.stringify(config), { status: configStatus }),
  }
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url.endsWith('/strategies')) { return Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', path: '/basic/login' }]))) }
    if (url.includes('page-request-access')) { return Promise.resolve(new Response(JSON.stringify(widget({}, ['steps', 'trail'], ['cards', 'request-access-card'])))) }
    return Promise.resolve(answers[url]?.() ?? new Response('{}', { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const urls = (fetchMock: ReturnType<typeof install>) => fetchMock.mock.calls.map(([input]) => (input instanceof Request ? input.url : String(input)))

const renderLogin = async () => {
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  await screen.findByLabelText('Username')
}
/** The last read the question makes has been answered, so an absent link is an answer and not a wait. */
const answered = async (fetchMock: ReturnType<typeof install>, last: string) => {
  await waitFor(() => { expect(urls(fetchMock).some((url) => url.includes(last))).toBe(true) })
  await act(async () => {
    await new Promise((resolve) => { setTimeout(resolve, 20) })
  })
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => { branding.paths = '/request-access/api/v1/' })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  localStorage.clear()
})

describe.each([
  ['configured', { requestAccountUrl: '/public/request-access' }],
  ['the portal\'s own', undefined],
])('the link (%s) follows the form it leads to', (_, login) => {
  beforeEach(() => { branding.login = login })

  it('is not shown when neither the service nor the page gives an address of the notice', async () => {
    const fetchMock = install({})
    await renderLogin()
    await answered(fetchMock, SOURCE)
    expect(screen.queryByRole('link', { name: LINK })).toBeNull()
  })

  it('is not shown when the service sends no texts and the page has no address', async () => {
    const fetchMock = install({ config: { resendEnabled: true } })
    await renderLogin()
    await answered(fetchMock, SOURCE)
    expect(screen.queryByRole('link', { name: LINK })).toBeNull()
  })

  it.each([
    ['the service gives the address', { config: source(NOTICE) }],
    ['the page gives it', { href: NOTICE }],
    ['the service cannot be read', { configStatus: 503 }],
    ['the form cannot be read', { formStatus: 403 }],
  ] satisfies [string, Install][])('is shown when %s', async (_name, given) => {
    const fetchMock = install(given)
    await renderLogin()
    expect(await screen.findByRole('link', { name: LINK })).toBeTruthy()
    // It was the form that was asked, not only the page.
    expect(urls(fetchMock)).toContain(`http://snowplow.test${call('forms', 'request-access')}`)
  })

  it('asks with no credential, reads only what can hold a form, and no source outside the allowlist', async () => {
    branding.paths = '/elsewhere/'
    const fetchMock = install({})
    await renderLogin()
    expect(await screen.findByRole('link', { name: LINK })).toBeTruthy()
    const asked = fetchMock.mock.calls.filter((_call, index) => urls(fetchMock)[index].startsWith('http://snowplow.test'))
    expect(asked).toHaveLength(3)
    for (const [, init] of asked) { expect(init).toMatchObject({ credentials: 'omit' }) }
    expect(JSON.stringify(asked)).not.toMatch(/authorization/i)
    expect(urls(fetchMock)).not.toContain(SOURCE)
  })
})
