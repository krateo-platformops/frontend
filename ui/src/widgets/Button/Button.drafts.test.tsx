// @vitest-environment jsdom
/** Button `drafts`: the label counts the named form's browser drafts, and the button is gone at 0. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import Button, { type ButtonWidgetData } from './Button'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))

beforeEach(() => {
  localStorage.clear()
  handleAction.mockClear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const draft = (owner: string, values: Record<string, unknown> = { name: 'x' }) => { localStorage.setItem(`K_draft__${owner}`, JSON.stringify(values)) }

const button = (extra: Partial<ButtonWidgetData> = {}) => (
  <MemoryRouter>
    <App>
      <Button {...({ uid: 'u',
        widgetData: {
          actions: { navigate: [{ id: 'open', path: '/alerts/new', type: 'navigate' }] },
          clickActionId: 'open',
          drafts: { label: 'Your drafts ({count})', owner: 'alert' },
          label: 'New alert',
          ...extra,
        } } as unknown as WidgetProps<ButtonWidgetData>)} />
    </App>
  </MemoryRouter>
)

describe('Button drafts', () => {
  it('0 drafts: the button is not drawn', () => {
    render(button())
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('1 and n drafts: the label says how many, and a click runs the action', async () => {
    draft('alert')
    const { unmount } = render(button())
    expect(screen.getByRole('button', { name: 'Your drafts (1)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    unmount()
    draft('alert:two'); draft('alert:three')
    render(button())
    expect(screen.getByRole('button', { name: 'Your drafts (3)' })).toBeTruthy()
  })

  it('does not count another form\'s drafts, or one with nothing filled in', () => {
    draft('other'); draft('alert', { __owner: 'alert', name: '' })
    render(button())
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('storage that cannot be read: hidden, never an error', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'key').mockImplementation(() => { throw new Error('blocked') })
    render(button())
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('CONTROL: without `drafts` the button is drawn with its label, whatever storage holds', () => {
    draft('alert')
    render(button({ drafts: undefined }))
    expect(screen.getByRole('button', { name: 'New alert' })).toBeTruthy()
  })
})
