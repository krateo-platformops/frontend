// @vitest-environment jsdom
/**
 * The dialog an action opens goes danger when the Button that opened it is: a danger Button's
 * confirmation OK matches it. A role that never draws danger (dismiss, agentiko) opens a plain one.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ButtonWidgetData } from './Button'
import Button from './Button'

const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

const click = (data: Partial<ButtonWidgetData>) => {
  const widgetData = {
    actions: { rest: [{ id: 'remove', resourceRefId: 'ref', type: 'rest' }] },
    clickActionId: 'remove',
    label: 'Remove',
    ...data,
  } as unknown as ButtonWidgetData
  const { container } = render(
    <MemoryRouter>
      <App>
        <Button resourcesRefs={{ items: [] }} uid='btn-danger' widget={{} as never} widgetData={widgetData} />
      </App>
    </MemoryRouter>,
  )
  fireEvent.click(container.querySelector('button')!)
  return (handleActionSpy.mock.calls[0] as unknown[])[9]
}

describe('Button widget — danger and the confirmation it opens', () => {
  it('a danger Button fires its action as a danger trigger', () => {
    expect(click({ danger: true })).toBe(true)
  })

  it('a plain Button does not', () => {
    expect(click({})).toBe(false)
  })

  it('a dismiss Button never draws danger, so it never opens a danger dialog', () => {
    expect(click({ danger: true, intent: 'dismiss' })).toBe(false)
  })
})
