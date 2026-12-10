import { describe, expect, it, vi } from 'vitest'

import type { ResourceRef, WidgetAction } from '../types/Widget'

import { rowExtras, runOpenDrawer, runOpenModal } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const ref = { path: '/call?resource=forms&name=fix-tag' } as ResourceRef
const ctxOf = () => {
  const ctx = { openDrawer: vi.fn(), openModal: vi.fn(), setLoading: vi.fn() }
  return { ctx, typed: ctx as unknown as ActionContext }
}
const runtimeOf = (row: Record<string, unknown> | undefined) => ({ customPayload: row }) as unknown as ActionRuntime
const drawer = (extras?: Record<string, string>) => ({ extras, id: 'fix', resourceRefId: 'fix', type: 'openDrawer' }) as unknown as WidgetAction & { type: 'openDrawer' }
const modal = (extras?: Record<string, string>) => ({ extras, id: 'fix', resourceRefId: 'fix', type: 'openModal' }) as unknown as WidgetAction & { type: 'openModal' }

describe('rowExtras: only the named fields of the row', () => {
  it('maps each extras key to the row field it names, and nothing else of the row', () => {
    expect(rowExtras({ policy: 'policyName', violationId: 'id' }, { id: 'v-1', policyName: 'tags', secretish: 'x' })).toEqual({ policy: 'tags', violationId: 'v-1' })
  })
  it('is undefined with no mapping, no row, or none of the named fields', () => {
    expect(rowExtras(undefined, { id: 'v-1' })).toBeUndefined()
    expect(rowExtras({ violationId: 'id' }, undefined)).toBeUndefined()
    expect(rowExtras({ violationId: 'id' }, { other: 'x' })).toBeUndefined()
    expect(rowExtras({}, { id: 'v-1' })).toBeUndefined()
  })
  it('skips a named field the row lacks and keeps the rest', () => {
    expect(rowExtras({ a: 'x', b: 'y' }, { x: '1' })).toEqual({ a: '1' })
  })
})

describe('openDrawer / openModal carry the row\'s extras', () => {
  it('two rows open the same drawer with different extras', () => {
    const { ctx, typed } = ctxOf()
    runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1' }))
    runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-2' }))
    expect(ctx.openDrawer.mock.calls.map((call) => (call[0] as { extras: unknown }).extras)).toEqual([{ violationId: 'v-1' }, { violationId: 'v-2' }])
    expect((ctx.openDrawer.mock.calls[0][0] as { widgetEndpoint: string }).widgetEndpoint).toBe(ref.path)
  })
  it('and the modal too', () => {
    const { ctx, typed } = ctxOf()
    runOpenModal(modal({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1' }))
    runOpenModal(modal({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-2' }))
    expect(ctx.openModal.mock.calls.map((call) => (call[0] as { extras: unknown }).extras)).toEqual([{ violationId: 'v-1' }, { violationId: 'v-2' }])
  })
  it('an action without the mapping opens exactly as before, whatever row it was fired for', () => {
    const { ctx, typed } = ctxOf()
    runOpenDrawer(drawer(), ref, typed, runtimeOf({ id: 'v-1' }))
    runOpenDrawer(drawer(), ref, typed)
    runOpenModal(modal(), ref, typed, runtimeOf({ id: 'v-1' }))
    expect(ctx.openDrawer.mock.calls[0][0]).toEqual({ size: undefined, title: undefined, widgetEndpoint: ref.path })
    expect(ctx.openDrawer.mock.calls[0][0]).not.toHaveProperty('extras')
    expect(ctx.openDrawer.mock.calls[1][0]).not.toHaveProperty('extras')
    expect(ctx.openModal.mock.calls[0][0]).not.toHaveProperty('extras')
  })
  it('a mapped action fired from no row (a button) opens without extras', () => {
    const { ctx, typed } = ctxOf()
    runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf(undefined))
    expect(ctx.openDrawer.mock.calls[0][0]).not.toHaveProperty('extras')
  })
})
