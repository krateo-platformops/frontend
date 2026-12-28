// @vitest-environment jsdom
/**
 * The bell says how many warnings there are to the person who cannot see its dot: its accessible name (and tooltip) carries the count,
 * and only then. With none, the name is the plain "Notifications": nothing permanent is added.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NotificationsBell } from './Notifications'

const harness = vi.hoisted(() => ({ notifications: [] as Array<{ type: string }> }))

vi.mock('./NotificationsContext', () => ({
  useNotifications: () => ({ isLoading: false, notifications: harness.notifications, open: false, scope: { kind: 'unscoped' }, setOpen: () => undefined }),
}))

afterEach(cleanup)

describe('the bell\'s name', () => {
  it('is plain when nothing is a warning', () => {
    harness.notifications = [{ type: 'Normal' }]
    render(<NotificationsBell />)
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy()
  })

  it('says one warning', () => {
    harness.notifications = [{ type: 'Normal' }, { type: 'Warning' }]
    render(<NotificationsBell />)
    expect(screen.getByRole('button', { name: 'Notifications, 1 warning' })).toBeTruthy()
  })

  it('says how many warnings', () => {
    harness.notifications = [{ type: 'Warning' }, { type: 'Warning' }, { type: 'Normal' }]
    render(<NotificationsBell />)
    expect(screen.getByRole('button', { name: 'Notifications, 2 warnings' })).toBeTruthy()
  })
})
