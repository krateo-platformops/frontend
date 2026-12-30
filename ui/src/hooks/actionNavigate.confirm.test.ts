/**
 * `requireConfirmation` on `openDrawer` and `openModal` asks before opening, as it does before `navigate` goes (frontend#1536). It
 * was read only for `navigate`, so on these two it changed nothing.
 */
import { describe, expect, it, vi } from 'vitest'

import type { ResourceRef, WidgetAction } from '../types/Widget'

import { runOpenDrawer, runOpenModal } from './actionNavigate'
import type { ActionContext } from './useHandleActions'

const ref = { path: '/call?resource=paragraphs&name=text' } as ResourceRef

const ctxOf = (answer: boolean) => {
  const ctx = { confirm: vi.fn(() => Promise.resolve(answer)), openDrawer: vi.fn(), openModal: vi.fn(), setLoading: vi.fn() }
  return { ctx, typed: ctx as unknown as ActionContext }
}

const drawer = (requireConfirmation?: boolean) => ({ id: 'open', requireConfirmation, resourceRefId: 'text', title: 'Title', type: 'openDrawer' }) as unknown as WidgetAction & { type: 'openDrawer' }
const modal = (requireConfirmation?: boolean) => ({ id: 'open', requireConfirmation, resourceRefId: 'text', title: 'Title', type: 'openModal' }) as unknown as WidgetAction & { type: 'openModal' }

describe('openDrawer and openModal with requireConfirmation', () => {
  it('ask first, and open once the person confirms', async () => {
    const { ctx, typed } = ctxOf(true)
    await runOpenDrawer(drawer(true), ref, typed)
    await runOpenModal(modal(true), ref, typed)

    expect(ctx.confirm).toHaveBeenCalledTimes(2)
    expect(ctx.openDrawer).toHaveBeenCalledTimes(1)
    expect(ctx.openModal).toHaveBeenCalledTimes(1)
  })

  it('open nothing when the person declines', async () => {
    const { ctx, typed } = ctxOf(false)
    await runOpenDrawer(drawer(true), ref, typed)
    await runOpenModal(modal(true), ref, typed)

    expect(ctx.openDrawer).not.toHaveBeenCalled()
    expect(ctx.openModal).not.toHaveBeenCalled()
  })

  it('without it, open at once and ask nothing', async () => {
    const { ctx, typed } = ctxOf(false)
    await runOpenDrawer(drawer(), ref, typed)
    await runOpenModal(modal(false), ref, typed)

    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.openDrawer).toHaveBeenCalledTimes(1)
    expect(ctx.openModal).toHaveBeenCalledTimes(1)
  })
})
