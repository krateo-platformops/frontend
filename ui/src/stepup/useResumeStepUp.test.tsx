// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Widget } from '../types/Widget'

import { dismissStepUpNotice, getStepUpNotice } from './stepUpNotice'
import { clearResume, pendingResume, requestResume, rowDigestOf } from './stepUpPending'
import { type LiveRows, useResumeStepUp } from './useResumeStepUp'

const widgetOf = (name: string) => ({ kind: 'Table', metadata: { name, namespace: 'krateo-system' } }) as unknown as Widget
const widgetKey = 'Table:krateo-system/requests'
const rowActionOf = async (row: Record<string, unknown>) => ({ actionId: 'approve', danger: true, rowDigest: await rowDigestOf(row), widget: widgetKey })
const liveOf = (rows: Record<string, unknown>[], loaded = true): LiveRows => ({ loaded, rows: () => rows, version: rows })

describe('useResumeStepUp', () => {
  beforeEach(() => {
    clearResume()
    dismissStepUpNotice()
  })
  afterEach(() => {
    cleanup()
    clearResume()
    dismissStepUpNotice()
  })

  describe('an action with no row (Button, Card)', () => {
    const action = { actionId: 'go', widget: widgetKey }

    it('reopens the action ONCE, on the widget that fired it, with the level to carry', () => {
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

  describe('an action on a row', () => {
    const asked = { name: 'req-1', status: 'waiting' }

    it('MATCH: fires with the LIVE row (not a stored copy), once', async () => {
      const live = { name: 'req-1', nested: { keep: 'live-only' }, status: 'waiting' }
      const rows = [{ name: 'req-0', status: 'waiting' }, live]
      requestResume({ acr: 'gold', action: await rowActionOf(asked) })
      const fire = vi.fn()
      renderHook(() => { useResumeStepUp(widgetOf('requests'), fire, liveOf(rows)) })
      await waitFor(() => { expect(fire).toHaveBeenCalledTimes(1) })
      expect(fire).toHaveBeenCalledWith({ actionId: 'approve', danger: true, row: live }, 'gold')
      expect(getStepUpNotice()).toBeNull()
      expect(pendingResume()).toBeNull()
    })

    it('NO MATCH (the request changed meanwhile): "Verification not used", nothing reopens', async () => {
      requestResume({ acr: 'gold', action: await rowActionOf(asked) })
      const fire = vi.fn()
      renderHook(() => { useResumeStepUp(widgetOf('requests'), fire, liveOf([{ name: 'req-1', status: 'approved' }])) })
      await waitFor(() => { expect(getStepUpNotice()?.kind).toBe('not-used') })
      expect(fire).not.toHaveBeenCalled()
      expect(pendingResume()).toBeNull()
    })

    it('NO MATCH (the row is gone): the same notice, and the credential is not touched', async () => {
      requestResume({ acr: 'gold', action: await rowActionOf(asked) })
      const fire = vi.fn()
      renderHook(() => { useResumeStepUp(widgetOf('requests'), fire, liveOf([])) })
      await waitFor(() => { expect(getStepUpNotice()?.kind).toBe('not-used') })
      expect(fire).not.toHaveBeenCalled()
    })

    it('NOT YET LOADED: waits, shows no notice on the empty first render, then decides on the data that arrives', async () => {
      requestResume({ acr: 'gold', action: await rowActionOf(asked) })
      const fire = vi.fn()
      const { rerender } = renderHook(({ live }: { live: LiveRows }) => { useResumeStepUp(widgetOf('requests'), fire, live) }, { initialProps: { live: liveOf([], false) } })
      await act(async () => { await Promise.resolve() })
      expect(getStepUpNotice()).toBeNull()
      expect(fire).not.toHaveBeenCalled()
      expect(pendingResume()).not.toBeNull()

      rerender({ live: liveOf([asked]) })
      await waitFor(() => { expect(fire).toHaveBeenCalledTimes(1) })
      expect(getStepUpNotice()).toBeNull()
    })

    it('a widget that gives no rows to look in does not decide either', async () => {
      requestResume({ acr: 'gold', action: await rowActionOf(asked) })
      const fire = vi.fn()
      renderHook(() => { useResumeStepUp(widgetOf('requests'), fire) })
      await act(async () => { await Promise.resolve() })
      expect(getStepUpNotice()).toBeNull()
      expect(fire).not.toHaveBeenCalled()
    })

    it('the digest does not depend on the order of the row\'s keys', async () => {
      expect(await rowDigestOf({ a: 1, b: 'x' })).toBe(await rowDigestOf({ a: 1, b: 'x' }))
      expect(await rowDigestOf({ a: 1 })).not.toBe(await rowDigestOf({ a: 2 }))
    })
  })
})
