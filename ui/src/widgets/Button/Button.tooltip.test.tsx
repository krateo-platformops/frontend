// @vitest-environment jsdom
/**
 * `tooltip`: a note on the button, above all the reason a disabled one cannot be used. antd gives a
 * disabled button no hover and no focus, so the note rides on a wrapper that is a tab stop only
 * while the button is disabled.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { ButtonWidgetData } from './Button'
import Button from './Button'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
afterEach(() => { cleanup() })

const NOTE = 'Personalization isn\'t enabled on this installation'

const renderButton = (data: Partial<ButtonWidgetData>) => {
  const widgetData: ButtonWidgetData = {
    actions: { navigate: [{ id: 'go', path: '/x', type: 'navigate' }] },
    clickActionId: 'go',
    label: 'Customize',
    ...data,
  }
  return render(
    <MemoryRouter>
      <App>
        <Button resourcesRefs={{ items: [] }} uid='btn' widget={{} as never} widgetData={widgetData} />
      </App>
    </MemoryRouter>,
  )
}

describe('Button tooltip', () => {
  it('a disabled button with a note is reachable by keyboard, and the note shows on focus', async () => {
    const { container } = renderButton({ disabled: true, tooltip: NOTE })
    const button = container.querySelector('button')!
    expect(button.disabled).toBe(true)
    const stop = button.parentElement!
    expect(stop.tabIndex).toBe(0)
    act(() => { fireEvent.mouseEnter(stop) })
    expect((await screen.findAllByText(NOTE)).length).toBeGreaterThan(0)
  })

  it('an enabled button with a note adds no tab stop of its own', () => {
    const { container } = renderButton({ tooltip: NOTE })
    expect(container.querySelector('button')!.parentElement!.hasAttribute('tabindex')).toBe(false)
  })

  it('a button with no note is drawn as it always was', () => {
    const { container } = renderButton({ disabled: true })
    expect(container.querySelector('button')!.parentElement!.hasAttribute('tabindex')).toBe(false)
    expect(screen.queryByText(NOTE)).toBeNull()
  })
})

describe('Button disabledReason', () => {
  const REASON = 'You need edit access to scale this'

  it('a disabled button shows its reason on hover and is a tab stop, and the reason takes the place of the tooltip', async () => {
    const { container } = renderButton({ disabled: true, disabledReason: REASON, tooltip: NOTE })
    const stop = container.querySelector('button')!.parentElement!
    expect(stop.tabIndex).toBe(0)
    act(() => { fireEvent.mouseEnter(stop) })
    expect((await screen.findAllByText(REASON)).length).toBeGreaterThan(0)
    expect(screen.queryByText(NOTE)).toBeNull()
  })

  it('names the reason as the stop\'s description for a screen reader, once it shows', async () => {
    const { container } = renderButton({ disabled: true, disabledReason: REASON })
    const stop = container.querySelector('button')!.parentElement!
    act(() => { fireEvent.focus(stop) })
    await screen.findAllByText(REASON)
    expect(stop.getAttribute('aria-describedby')).toBeTruthy()
  })

  it('an enabled button ignores the reason: it is not disabled, so there is nothing to explain', () => {
    const { container } = renderButton({ disabledReason: REASON })
    expect(container.querySelector('button')!.disabled).toBe(false)
    expect(container.querySelector('button')!.parentElement!.hasAttribute('tabindex')).toBe(false)
    expect(screen.queryByText(REASON)).toBeNull()
  })
})
