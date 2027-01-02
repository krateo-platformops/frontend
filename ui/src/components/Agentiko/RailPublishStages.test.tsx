// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ConfigContext } from '../../context/ConfigContext'
import { setLocale } from '../../i18n'

import { MessageBubble } from './RailTranscript'
import type { AgentikoMessage } from './types'

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
  vi.stubGlobal('ResizeObserver', class { disconnect() { /* none */ } observe() { /* none */ } unobserve() { /* none */ } })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const config = { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, params: { FRONTEND_NAMESPACE: 'krateo-system' } }

const draw = (message: AgentikoMessage) => render(
  <MemoryRouter>
    <ConfigContext.Provider value={{ config } as never}>
      <MessageBubble message={message} onRetryClaims={() => undefined} streaming={false} />
    </ConfigContext.Provider>
  </MemoryRouter>,
)

const base: AgentikoMessage = { createdAt: 0, id: 'status', role: 'assistant', text: 'Creating the repository.' }

describe('the rail lists the four stages of a publish', () => {
  it('names all four, the later ones waiting, from the objects', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      const query = new URL(url).searchParams
      return Promise.resolve(query.get('name') === 'publish-demo'
        ? new Response(JSON.stringify({ status: { conditions: [{ status: 'True', type: 'Ready' }] } }), { status: 200 })
        : new Response('{}', { status: 404 }))
    }))
    draw({ ...base, publishClaim: { namespace: 'demo', publishName: 'publish-demo' } })
    await waitFor(() => { expect(screen.getByTestId('builder-publish-stages')).toBeTruthy() }, { timeout: 8000 })
    const text = within(screen.getByTestId('builder-publish-stages')).getByRole('list').textContent ?? ''
    for (const title of ['Publish recorded', 'Repository', 'Files', 'Change request']) { expect(text).toContain(title) }
    expect(text).not.toContain('Recorded and prepared.')
    // The language changes after the read: the names follow it, with no new read needed.
    await act(async () => { await setLocale('it') })
    await waitFor(() => { expect(screen.getByTestId('builder-publish-stages').textContent).toContain('Pubblicazione registrata') })
    await act(async () => { await setLocale('en') })
  }, 10_000)

  it('draws no stages under any other message', () => {
    draw(base)
    expect(screen.queryByTestId('builder-publish-stages')).toBeNull()
  })
})
