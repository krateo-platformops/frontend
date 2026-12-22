// @vitest-environment jsdom
/**
 * The drawer with no events points somewhere. The footer (and its Incidents link) is not drawn with nothing to list, so an empty
 * drawer was a dead end; it now offers Open Incidents, to a person who may open it, and not when the scope itself is empty.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { EventScope } from '../../hooks/sseClient'

import { NotificationsDrawer } from './Notifications'

const harness = vi.hoisted(() => ({ routes: [] as { path: string; resourceRefId: string }[], scope: { kind: 'unscoped' } as unknown }))
const navigateMock = vi.hoisted(() => vi.fn())

vi.mock('./NotificationsContext', () => ({
  useNotifications: () => ({ isLoading: false, notifications: [], open: true, scope: harness.scope, setOpen: () => undefined }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ deniedRoutes: [], menuRoutes: harness.routes }) }))
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => navigateMock,
}))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  navigateMock.mockClear()
  harness.routes = []
  harness.scope = { kind: 'unscoped' }
})

const open = (scope: EventScope = { kind: 'unscoped' }) => {
  harness.scope = scope
  render(<NotificationsDrawer />)
}

describe('the empty notifications drawer', () => {
  it('offers Open Incidents when the person may open it, and the click goes there', () => {
    harness.routes = [{ path: '/incidents', resourceRefId: 'incidents' }]
    open()
    expect(screen.getByText('No events')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Incidents' }))
    expect(navigateMock).toHaveBeenCalledWith('/incidents')
  })

  it('control: offers nothing when the person may not open Incidents', () => {
    open()
    expect(screen.getByText('No events')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open Incidents' })).toBeNull()
  })

  it('control: an empty scope says so and offers nothing', () => {
    harness.routes = [{ path: '/incidents', resourceRefId: 'incidents' }]
    open({ kind: 'none' })
    expect(screen.getByText('No events are in scope for you')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open Incidents' })).toBeNull()
  })
})
