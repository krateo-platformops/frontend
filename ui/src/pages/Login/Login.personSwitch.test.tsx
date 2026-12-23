// @vitest-environment jsdom
/**
 * THROUGH THE REAL SIGN-IN FORM: the first person's session ran out (no sign-out), and somebody else signs in on the same browser.
 * The earlier person's conversations must not be there for them. This test drives Login itself, so it is red if the form (or any
 * other writer of the sign-in) writes it without the comparison; it is the control for utils/signInSession.test.ts.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { agentikoConversationStore } from '../../components/Agentiko/conversationStore'
import { ARCHIVE_KEY, CURRENT_KEY } from '../../components/Agentiko/storageKeys'
import { adoptStoredPerson } from '../../utils/signInSession'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))
const session = (username: string) => ({ accessToken: `token-${username}`, groups: [], user: { avatarURL: '', displayName: username, username } })

const signInAs = async (username: string) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
    ? new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), { status: 200 })
    : new Response(JSON.stringify(session(username)), { status: 200 }))))
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  fireEvent.change(await screen.findByLabelText('Username'), { target: { value: username } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } })
  fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))
  await waitFor(() => { expect((JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username).toBe(username) })
}

const adaWasHere = () => {
  localStorage.setItem('K_user', JSON.stringify(session('ada')))
  // a tab opened while Ada was signed in: it holds Ada, and may write what is hers
  adoptStoredPerson()
  agentikoConversationStore.setMessages([{ createdAt: 1, id: 'u1', role: 'user', text: 'a question of ada' }])
  agentikoConversationStore.archiveAndReset()
  agentikoConversationStore.setMessages([{ createdAt: 2, id: 'u2', role: 'user', text: 'a live question of ada' }])
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  agentikoConversationStore.reset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('Login after another person’s session ran out', () => {
  it('a different person signs in: the earlier conversations are gone, from storage and from memory', async () => {
    adaWasHere()
    expect(localStorage.getItem(ARCHIVE_KEY)).toContain('a question of ada')
    await signInAs('grace')
    expect(localStorage.getItem(CURRENT_KEY)).toBeNull()
    expect(localStorage.getItem(ARCHIVE_KEY)).toBeNull()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
  })

  it('the same person signs in again: everything is kept', async () => {
    adaWasHere()
    await signInAs('ada')
    expect(localStorage.getItem(ARCHIVE_KEY)).toContain('a question of ada')
    expect(agentikoConversationStore.getSnapshot().messages).toHaveLength(1)
  })
})
