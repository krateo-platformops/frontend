// @vitest-environment jsdom
/**
 * The session-expired card's logo (portal design-system audit, 2026-12): the bundled mark and a tenant's
 * `login.logoUrl` are LIGHT marks, drawn bare on the white card they were white on white in the light
 * theme — a blank 100px band above the title. They sit on the sign-in card's brand band now (a gradient
 * whose stops are the same in both themes), exactly as on the sign-in page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { __resetSessionResume, raiseSessionExpired } from '../../utils/sessionResume'
import brandStyles from '../BrandFrame/BrandFrame.module.css'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))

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

afterEach(() => {
  cleanup()
  __resetSessionResume()
  vi.unstubAllGlobals()
})

describe('SessionResumeModal — the logo', () => {
  it('sits on the brand band, not bare on the card', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), { status: 200 }))))
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <SessionResumeModal />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    act(() => { void raiseSessionExpired() })
    await screen.findByRole('dialog')
    const logo = screen.getByRole('img', { name: 'Krateo | PlatformOps' })
    expect(logo.parentElement?.classList.contains(brandStyles.band)).toBe(true)
  })
})
