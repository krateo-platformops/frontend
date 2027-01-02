import { describe, expect, it, vi } from 'vitest'

import type { ResourceRef, WidgetAction } from '../types/Widget'
import { writtenExtras } from '../utils/writtenExtras'

import { rowExtras, runOpenDrawer, runOpenModal } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const ref = { path: '/call?resource=forms&name=fix-tag' } as ResourceRef
const ctxOf = () => {
  const ctx = { openDrawer: vi.fn(), openModal: vi.fn(), setLoading: vi.fn() }
  return { ctx, typed: ctx as unknown as ActionContext }
}
const runtimeOf = (row: Record<string, unknown> | undefined) => ({ customPayload: row }) as unknown as ActionRuntime
const drawer = (extras?: Record<string, string>) => ({ extras, id: 'fix', resourceRefId: 'fix', type: 'openDrawer' }) as unknown as WidgetAction & { type: 'openDrawer' }
const drawerWith = (extrasValues: Record<string, unknown> | undefined, extras?: Record<string, string>) => ({ extras, extrasValues, id: 'fix', resourceRefId: 'fix', type: 'openDrawer' }) as unknown as WidgetAction & { type: 'openDrawer' }
const modalWith = (extrasValues: Record<string, unknown> | undefined) => ({ extrasValues, id: 'fix', resourceRefId: 'fix', type: 'openModal' }) as unknown as WidgetAction & { type: 'openModal' }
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
    void runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1' }))
    void runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-2' }))
    expect(ctx.openDrawer.mock.calls.map((call) => (call[0] as { extras: unknown }).extras)).toEqual([{ violationId: 'v-1' }, { violationId: 'v-2' }])
    expect((ctx.openDrawer.mock.calls[0][0] as { widgetEndpoint: string }).widgetEndpoint).toBe(ref.path)
  })
  it('and the modal too', () => {
    const { ctx, typed } = ctxOf()
    void runOpenModal(modal({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1' }))
    void runOpenModal(modal({ violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-2' }))
    expect(ctx.openModal.mock.calls.map((call) => (call[0] as { extras: unknown }).extras)).toEqual([{ violationId: 'v-1' }, { violationId: 'v-2' }])
  })
  it('an action without the mapping opens exactly as before, whatever row it was fired for', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(drawer(), ref, typed, runtimeOf({ id: 'v-1' }))
    void runOpenDrawer(drawer(), ref, typed)
    void runOpenModal(modal(), ref, typed, runtimeOf({ id: 'v-1' }))
    expect(ctx.openDrawer.mock.calls[0][0]).toEqual({ size: undefined, title: undefined, widgetEndpoint: ref.path })
    expect(ctx.openDrawer.mock.calls[0][0]).not.toHaveProperty('extras')
    expect(ctx.openDrawer.mock.calls[1][0]).not.toHaveProperty('extras')
    expect(ctx.openModal.mock.calls[0][0]).not.toHaveProperty('extras')
  })
  it('a mapped action fired from no row (a button) opens without extras', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(drawer({ violationId: 'id' }), ref, typed, runtimeOf(undefined))
    expect(ctx.openDrawer.mock.calls[0][0]).not.toHaveProperty('extras')
  })
})

describe('writtenExtras: values the server wrote, taken as the text they are', () => {
  it('keeps text as written, whatever characters it holds', () => {
    // eslint-disable-next-line no-template-curly-in-string -- a test value: dollar and braces in written text are the point
    const odd = { name: 'my web/app "v2" & more', ns: 'ns-with-ünïcode', quote: "it's {braces} ${x} \\n" }
    expect(writtenExtras(odd)).toEqual(odd)
  })
  it('leaves out a value that is missing, empty or not text, and is undefined when none is left', () => {
    expect(writtenExtras({ empty: '', flag: true, n: 3, name: 'a', nested: { a: 1 }, none: null, nothing: undefined })).toEqual({ name: 'a' })
    expect(writtenExtras({ empty: '', none: null })).toBeUndefined()
    expect(writtenExtras({})).toBeUndefined()
    expect(writtenExtras(undefined)).toBeUndefined()
  })
  it('keeps at most 16 values, each cut at 512 characters', () => {
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, 'x'.repeat(600)]))
    const kept = writtenExtras(many) as Record<string, string>
    expect(Object.keys(kept)).toHaveLength(16)
    expect(kept.k0).toHaveLength(512)
  })
})

describe('openDrawer / openModal carry the values the server wrote', () => {
  it('a button (no row) opens the drawer with them', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(drawerWith({ rowName: 'my-web-app', rowNamespace: 'alex' }), ref, typed)
    expect(ctx.openDrawer.mock.calls[0][0]).toMatchObject({ extras: { rowName: 'my-web-app', rowNamespace: 'alex' }, widgetEndpoint: ref.path })
  })
  it('and the modal too', () => {
    const { ctx, typed } = ctxOf()
    void runOpenModal(modalWith({ rowName: 'my-web-app' }), ref, typed, runtimeOf(undefined))
    expect(ctx.openModal.mock.calls[0][0]).toMatchObject({ extras: { rowName: 'my-web-app' } })
  })
  it('a missing value opens as if the key were not there; with none at all it opens exactly as before', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(drawerWith({ rowName: 'a', rowNamespace: '' }), ref, typed)
    void runOpenDrawer(drawerWith({ rowName: '' }), ref, typed)
    void runOpenDrawer(drawerWith(undefined), ref, typed)
    expect((ctx.openDrawer.mock.calls[0][0] as { extras: unknown }).extras).toEqual({ rowName: 'a' })
    expect(ctx.openDrawer.mock.calls[1][0]).not.toHaveProperty('extras')
    expect(ctx.openDrawer.mock.calls[2][0]).not.toHaveProperty('extras')
  })
  it('a row action is unchanged by the new field being absent, and a written value wins over a row field of the same name', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(drawerWith(undefined, { violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1' }))
    void runOpenDrawer(drawerWith({ violationId: 'written' }, { policy: 'policyName', violationId: 'id' }), ref, typed, runtimeOf({ id: 'v-1', policyName: 'tags' }))
    expect((ctx.openDrawer.mock.calls[0][0] as { extras: unknown }).extras).toEqual({ violationId: 'v-1' })
    expect((ctx.openDrawer.mock.calls[1][0] as { extras: unknown }).extras).toEqual({ policy: 'tags', violationId: 'written' })
  })
})
