// @vitest-environment jsdom
/**
 * The page for an address that opens nothing (FE-D2): the title is a sentence with no "404" in it, the code and
 * the address are in the body, and both ways forward are in-app: Go to {first page} without a reload, and a
 * search that opens with the address's last segment typed.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'

let mockMenuRoutes: AppRoute[] = []
let mockDenied: Array<{ path: string; title: string }> = []
let mockLanding: string | undefined
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ deniedRoutes: mockDenied, landing: mockLanding, menuRoutes: mockMenuRoutes }) }))

const { default: Page404, lastPathSegment } = await import('./Page404')

const Where = () => <span data-testid='where'>{useLocation().pathname}{useLocation().search}</span>

const renderAt = (path: string, routes: AppRoute[] = [{ path: '/dashboard', resourceRefId: '', title: 'Dashboard' }]) => {
  mockMenuRoutes = routes
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Page404 />} path='/compositions/*' />
        <Route element={<Where />} path='*' />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  mockDenied = []
  mockLanding = undefined
})

describe('Page404', () => {
  it('titles what happened in a sentence, with no "404" in the title, and keeps the code and the address in the body', () => {
    renderAt('/compositions/shop/old-name')
    expect(screen.getByText('We can’t find that page').textContent).not.toMatch(/404/)
    const body = document.body.textContent ?? ''
    expect(body).toMatch(/error code is 404/)
    expect(body).toMatch(/\/compositions\/shop\/old-name/)
  })

  it('names the page Go to opens, the navigation\'s first, by its sidebar label', () => {
    renderAt('/compositions/x')
    expect(screen.getByRole('button', { name: 'Go to Dashboard' })).toBeTruthy()
  })

  it('does not name a page the person is refused: Go to names the first they may open', () => {
    mockDenied = [{ path: '/dashboard', title: 'Dashboard' }]
    renderAt('/compositions/x', [{ path: '/dashboard', resourceRefId: '', title: 'Dashboard' }, { path: '/compositions', resourceRefId: '', title: 'Compositions' }])
    expect(screen.getByRole('button', { name: 'Go to Compositions' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Go to Dashboard' })).toBeNull()
  })

  it('names the declared landing when the navigation has one', () => {
    mockLanding = '/compositions'
    renderAt('/compositions/x', [{ path: '/dashboard', resourceRefId: '', title: 'Dashboard' }, { path: '/compositions', resourceRefId: '', title: 'Compositions' }])
    expect(screen.getByRole('button', { name: 'Go to Compositions' })).toBeTruthy()
  })

  it('with no label for that page, says so without inventing a name', () => {
    renderAt('/compositions/x', [{ path: '/dashboard', resourceRefId: '' }])
    expect(screen.getByRole('button', { name: 'Go to the first page' })).toBeTruthy()
  })

  it('goes to the home address inside the app, without a page load', () => {
    const before = window.location.href
    renderAt('/compositions/x')
    fireEvent.click(screen.getByRole('button', { name: 'Go to Dashboard' }))
    expect(screen.getByTestId('where').textContent).toBe('/')
    expect(window.location.href).toBe(before)
  })

  it('offers a search seeded with the last segment of the address', () => {
    renderAt('/compositions/shop/old-name')
    fireEvent.click(screen.getByRole('button', { name: /Search for (?:"old-name"|“old-name”)/ }))
    expect(screen.getByTestId('where').textContent).toBe('/search?q=old-name')
  })

  it('offers no search when the address has no segment to search for', () => {
    mockMenuRoutes = []
    render(<MemoryRouter initialEntries={['/']}><Page404 /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /Search for/ })).toBeNull()
  })
})

describe('lastPathSegment', () => {
  it('reads percent-escapes back and survives a broken one', () => {
    expect(lastPathSegment('/a/b%20c')).toBe('b c')
    expect(lastPathSegment('/a/%E0%A4%A')).toBe('%E0%A4%A')
    expect(lastPathSegment('/')).toBe('')
  })
})
