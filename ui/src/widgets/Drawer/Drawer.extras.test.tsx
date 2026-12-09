// @vitest-environment jsdom
/**
 * A row action's extras reach the widget the drawer opens: its WidgetRenderer is handed them, so two rows
 * are two reads. Without any, it is handed none.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Drawer, { closeDrawer, openDrawer } from './Drawer'

vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ extras, widgetEndpoint }: { extras?: unknown; widgetEndpoint: string }) => <div data-testid='widget'>{widgetEndpoint}|{JSON.stringify(extras ?? null)}</div>,
}))

afterEach(() => {
  act(() => { closeDrawer() })
  cleanup()
})

describe('Drawer extras', () => {
  it('hands the opened widget the extras of the row, and a different row\'s on the next open', async () => {
    render(<Drawer />)
    act(() => { openDrawer({ extras: { violationId: 'v-1' }, title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|{"violationId":"v-1"}')
    act(() => { openDrawer({ extras: { violationId: 'v-2' }, title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|{"violationId":"v-2"}')
  })
  it('hands none when the action named none', async () => {
    render(<Drawer />)
    act(() => { openDrawer({ title: 'Fix', widgetEndpoint: '/call?name=fix' }) })
    expect((await screen.findByTestId('widget')).textContent).toBe('/call?name=fix|null')
  })
})
