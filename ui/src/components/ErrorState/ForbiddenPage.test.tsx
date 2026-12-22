// @vitest-environment jsdom
/**
 * The page a person's account may not read (FE-D2): one plain sentence naming the account and the page, no
 * server text as the message, the details an administrator needs, and a way forward that stays in the app.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'
import { setLocale } from '../../i18n'

let mockMenuRoutes: AppRoute[] = []
let mockLanding: string | undefined
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ deniedRoutes: [], landing: mockLanding, menuRoutes: mockMenuRoutes }) }))
vi.stubGlobal('__APP_BUILD__', 'abc1234')

const copied = vi.hoisted(() => vi.fn())
vi.mock('react-copy-to-clipboard-ts', () => ({
  CopyToClipboard: ({ children, onCopy, text }: { children: React.ReactElement<{ onClick?: () => void }>; onCopy: () => void; text: string }) => (
    <span onClick={() => { copied(text); onCopy() }}>{children}</span>
  ),
}))

const { default: ForbiddenPage } = await import('./ForbiddenPage')

const Where = () => <span data-testid='where'>{useLocation().pathname}</span>
const renderAt = (path: string, routes: AppRoute[], landing?: string) => {
  mockMenuRoutes = routes
  mockLanding = landing
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<ForbiddenPage />} path='/audit' />
        <Route element={<Where />} path='*' />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { localStorage.setItem('K_user', JSON.stringify({ groups: ['devs'], user: { username: 'alex' } })) })
afterEach(async () => {
  cleanup()
  localStorage.clear()
  await setLocale('en')
})

describe('ForbiddenPage', () => {
  const routes: AppRoute[] = [{ path: '/dashboard', resourceRefId: '', title: 'Dashboard' }, { path: '/audit', resourceRefId: '', title: 'Audit' }]

  it('says whose account and which page, in one sentence, with a title that is not a code', () => {
    renderAt('/audit', routes)
    expect(screen.getByText('This page isn’t available to you')).toBeTruthy()
    expect(document.body.textContent).toContain('Your account (alex) is not allowed to read Audit.')
  })

  it('without a title for the page it still says so, without inventing a name', () => {
    renderAt('/audit', [{ path: '/dashboard', resourceRefId: '' }])
    expect(document.body.textContent).toContain('is not allowed to read this page')
  })

  it('shows the details line an administrator needs, and copies exactly it', () => {
    renderAt('/audit', routes)
    const line = screen.getByTestId('support-details')
    expect(line.textContent).toMatch(/^\/audit · alex · groups: devs · .* UTC · portal build abc1234$/)
    fireEvent.click(screen.getByRole('button', { name: /Copy details for your administrator/ }))
    expect(copied).toHaveBeenCalledWith(line.textContent)
    expect(screen.getByRole('button', { name: /Copied/ })).toBeTruthy()
  })

  it('goes to the first page inside the app, at that page’s own address', () => {
    renderAt('/audit', routes)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Dashboard' }))
    expect(screen.getByTestId('where').textContent).toBe('/dashboard')
  })

  it('never offers the page that was just refused: the landing page is skipped when it is this one', () => {
    renderAt('/dashboard', routes, '/dashboard')
    expect(screen.queryByRole('button', { name: 'Go to Dashboard' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Go to Audit' }))
    expect(screen.getByTestId('where').textContent).toBe('/audit')
  })

  it('with no other page to offer, leaves the button out', () => {
    mockMenuRoutes = []
    renderAt('/audit', [{ path: '/audit', resourceRefId: '', title: 'Audit' }])
    expect(screen.queryByRole('button', { name: /^Go to / })).toBeNull()
    // The details and the way to copy them stay.
    expect(screen.getByRole('button', { name: /Copy details for your administrator/ })).toBeTruthy()
  })

  it('draws the details line in parts that never break inside, and copies it whole', () => {
    renderAt('/audit', routes)
    const parts = [...screen.getByTestId('support-details').querySelectorAll('span')].map((span) => span.textContent)
    expect(parts.some((part) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/.test(part ?? ''))).toBe(true)
  })

  it('speaks Italian', async () => {
    await setLocale('it')
    renderAt('/audit', routes)
    expect(screen.getByText('Questa pagina non è disponibile per te')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Copia i dettagli per il tuo amministratore/ })).toBeTruthy()
  })
})
