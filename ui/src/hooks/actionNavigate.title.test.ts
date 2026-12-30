/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
import { describe, expect, it, vi } from 'vitest'

import type { ResourceRef, WidgetAction } from '../types/Widget'

import { runOpenDrawer, runOpenModal, titleFromRow } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const ref = { path: '/call?resource=cards&name=audit-record' } as ResourceRef
const ctxOf = () => {
  const ctx = { openDrawer: vi.fn(), openModal: vi.fn(), setLoading: vi.fn() }
  return { ctx, typed: ctx as unknown as ActionContext }
}
const runtimeOf = (row: Record<string, unknown> | undefined) => ({ customPayload: row }) as unknown as ActionRuntime
const open = (type: 'openDrawer' | 'openModal', title: string) => ({ id: 'view', resourceRefId: 'record', title, type }) as unknown as WidgetAction & { type: 'openDrawer' }

describe('a title written once for every row names the row that was clicked', () => {
  const ROW = { action: 'Delete', name: 'db-credentials', resource: 'secrets' }

  it('fills ${field} from the row, in a drawer and in a dialog', () => {
    const { ctx, typed } = ctxOf()
    void runOpenDrawer(open('openDrawer', '${action} ${resource} · ${name}'), ref, typed, runtimeOf(ROW))
    void runOpenModal(open('openDrawer', '${action} ${resource} · ${name}') as never, ref, typed, runtimeOf(ROW))
    expect(ctx.openDrawer.mock.calls[0][0]).toMatchObject({ title: 'Delete secrets · db-credentials' })
    expect(ctx.openModal.mock.calls[0][0]).toMatchObject({ title: 'Delete secrets · db-credentials' })
  })

  it('a row with no value for a field gets the title without it, never a gap or a raw placeholder', () => {
    expect(titleFromRow('${action} ${resource} · ${name}', { action: 'Update', resource: 'compositions' })).toBe('Update compositions')
    expect(titleFromRow('${action} ${resource} · ${name}', { name: 'x' })).toBe('x')
    expect(titleFromRow('Record · ${name}', {})).toBe('Record')
    expect(titleFromRow('${name}', undefined)).toBe('')
  })

  it('CONTROL: a title with no placeholder, and no title, are returned as they are', () => {
    expect(titleFromRow('Audit record', { name: 'x' })).toBe('Audit record')
    expect(titleFromRow(undefined, { name: 'x' })).toBeUndefined()
  })
})
