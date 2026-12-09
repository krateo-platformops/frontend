// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Widget } from '../types/Widget'

import { clearResume, requestResume } from './stepUpPending'
import { useResumeStepUp } from './useResumeStepUp'

const widgetOf = (name: string) => ({ kind: 'Table', metadata: { name, namespace: 'krateo-system' } }) as unknown as Widget
const action = { actionId: 'approve', danger: true, row: { name: 'req-1' }, widget: 'Table:krateo-system/requests' }

describe('useResumeStepUp', () => {
  beforeEach(() => { clearResume() })
  afterEach(() => {
    cleanup()
    clearResume()
  })

  it('reopens the action ONCE, on the widget that fired it, with its row and the level to carry', () => {
    const fire = vi.fn()
    const { rerender } = renderHook(() => { useResumeStepUp(widgetOf('requests'), fire) })
    act(() => { requestResume({ acr: 'gold', action }) })
    expect(fire).toHaveBeenCalledTimes(1)
    expect(fire).toHaveBeenCalledWith(action, 'gold')
    rerender()
    expect(fire).toHaveBeenCalledTimes(1)
  })

  it('fires when the widget mounts AFTER the request (the page loads after the trip back)', () => {
    requestResume({ acr: 'gold', action })
    const fire = vi.fn()
    renderHook(() => { useResumeStepUp(widgetOf('requests'), fire) })
    expect(fire).toHaveBeenCalledTimes(1)
  })

  it('another widget does not take it', () => {
    const other = vi.fn()
    const own = vi.fn()
    renderHook(() => { useResumeStepUp(widgetOf('other'), other) })
    renderHook(() => { useResumeStepUp(widgetOf('requests'), own) })
    act(() => { requestResume({ acr: 'gold', action }) })
    expect(other).not.toHaveBeenCalled()
    expect(own).toHaveBeenCalledTimes(1)
  })

  it('a widget with no identity never fires', () => {
    const fire = vi.fn()
    renderHook(() => { useResumeStepUp(undefined, fire) })
    act(() => { requestResume({ acr: 'gold', action }) })
    expect(fire).not.toHaveBeenCalled()
  })
})
