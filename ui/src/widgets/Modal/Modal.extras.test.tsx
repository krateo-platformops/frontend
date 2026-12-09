// @vitest-environment jsdom
/**
 * A row action's extras reach the widget the modal opens: its WidgetRenderer is handed them, so two rows
 * are two reads. Without any, it is handed none.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Modal, { closeModal, openModal } from './Modal'

vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ extras, widgetEndpoint }: { extras?: unknown; widgetEndpoint: string }) => <div data-testid='widget'>{widgetEndpoint}|{JSON.stringify(extras ?? null)}</div>,
}))

afterEach(() => {
  act(() => { closeModal() })
  cleanup()
})

describe('Modal extras', () => {
  it('hands the opened widget the extras of the row, and a different row\'s on the next open', async () => {
    render(<Modal />)
    act(() => { openModal({ extras: { violationId: 'v-1' }, title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|{"violationId":"v-1"}')
    act(() => { openModal({ extras: { violationId: 'v-2' }, title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|{"violationId":"v-2"}')
  })
  it('hands none when the action named none', async () => {
    render(<Modal />)
    act(() => { openModal({ title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|null')
  })
})
