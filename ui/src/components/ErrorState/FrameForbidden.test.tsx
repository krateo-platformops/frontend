// @vitest-environment jsdom
/**
 * The page a signed-in person sees when the app's own frame (the INIT layout) answers 403: no sidebar and no header, so the page
 * carries the way out. Sign out works, the details are one copyable line, the person is named from the session, the server's text
 * is not shown, "group" is never claimed, and there is no "go back" (there is nowhere to go).
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { getLocale } from '../../i18n/locale'

vi.stubGlobal('__APP_BUILD__', 'abc1234')
const copied = vi.hoisted(() => vi.fn())
vi.mock('react-copy-to-clipboard-ts', () => ({
  CopyToClipboard: ({ children, onCopy, text }: { children: React.ReactElement<{ onClick?: () => void }>; onCopy: () => void; text: string }) => (
    <span onClick={() => { copied(text); onCopy() }}>{children}</span>
  ),
}))
const boot = vi.hoisted(() => ({ state: { identity: 'robin', read: null as object | null, status: 'ready' } }))
vi.mock('../../i18n/LocaleBoot', () => ({ useLocaleBootState: () => boot.state }))

const { default: FrameForbidden } = await import('./FrameForbidden')

const Where = () => <span data-testid='where'>{useLocation().pathname}</span>
const draw = (path = '/dashboard') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route element={<FrameForbidden />} path={path} />
      <Route element={<Where />} path='*' />
    </Routes>
  </MemoryRouter>,
)
const signIn = (user: Record<string, string> | null) => {
  if (user) {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 'x', groups: ['team-a', 'team-b'], user }))
  } else {
    localStorage.removeItem('K_user')
  }
}

describe('FrameForbidden', () => {
  beforeEach(async () => {
    boot.state = { identity: 'robin', read: { available: true, orgDefault: null, personal: null, state: 'ready' }, status: 'ready' }
    copied.mockClear()
    signIn({ displayName: 'Robin Rossi', username: 'robin' })
    await setLocale('en')
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('says whose account is signed in, in plain words, and claims nothing about a group', () => {
    draw()
    expect(screen.getByText('This portal isn’t open to your account yet')).toBeTruthy()
    expect(screen.getByText('You’re signed in as Robin Rossi. Ask an administrator to give you access, and send them the details below.')).toBeTruthy()
    // The sentence and the title, not the details line (which lists the person's groups for the administrator).
    expect(document.querySelector('.ant-result-title')?.textContent ?? '').not.toMatch(/group/i)
    expect(document.querySelector('.ant-result-subtitle')?.textContent ?? '').not.toMatch(/group/i)
  })

  it('names the username when there is no display name, and nobody when the session has no name', () => {
    signIn({ username: 'robin' })
    draw()
    expect(screen.getByText(/signed in as robin\./)).toBeTruthy()
    cleanup()
    signIn(null)
    draw()
    expect(screen.getByText('You’re signed in. Ask an administrator to give you access, and send them the details below.')).toBeTruthy()
  })

  it('Sign out is there and goes to /logout', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByTestId('where').textContent).toBe('/logout')
  })

  it('has no way back: nowhere to go', () => {
    draw()
    expect(screen.queryByRole('button', { name: /go back|first page/i })).toBeNull()
  })

  it('Copy details copies one line with the address, the status and the groups', () => {
    draw('/dashboard')
    fireEvent.click(screen.getByRole('button', { name: /copy details/i }))
    expect(copied).toHaveBeenCalledTimes(1)
    const text = String(copied.mock.calls[0][0])
    expect(text).toContain('/dashboard')
    expect(text).toContain('HTTP 403')
    expect(text).toContain('team-a')
    expect(text.includes('\n')).toBe(false)
  })

  it('the keyboard reaches Copy details first, then Sign out, and nothing else', () => {
    draw()
    const buttons = Array.from(document.querySelectorAll('button, a, [tabindex]:not([tabindex="-1"])'))
    expect(buttons.map((node) => node.textContent?.trim())).toEqual(['Copy details for your administrator', 'Sign out'])
  })

  it('Sign out works with no header or menu on screen, after a Copy that went nowhere', () => {
    draw()
    expect(document.querySelector('header, nav')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /copy details/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByTestId('where').textContent).toBe('/logout')
  })

  it('keeps the details on the page as text, so a failed copy can be done by hand, and leaves out what is not known', () => {
    signIn({ username: 'robin' })
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 'x', user: { username: 'robin' } }))
    draw('/dashboard')
    const line = screen.getByTestId('support-details').textContent ?? ''
    expect(line).toContain('/dashboard')
    expect(line).toContain('robin')
    expect(line).not.toMatch(/gruppi|groups:/)
    expect(line).not.toMatch(/undefined|null|\{|x$/)
    expect(line).not.toContain('accessToken')
  })

  it('uses the browser\'s language when the language read failed', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['it-IT'])
    boot.state = { identity: 'robin', read: null, status: 'ready' }
    draw()
    await waitFor(() => { expect(getLocale()).toBe('it') })
    expect(screen.getByText('Questo portale non è ancora aperto al tuo account')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Esci' })).toBeTruthy()
  })

  it('keeps the person\'s language when the read worked', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['it-IT'])
    draw()
    await Promise.resolve()
    expect(getLocale()).toBe('en')
  })
})
