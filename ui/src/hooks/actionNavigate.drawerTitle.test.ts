/**
 * A drawer's title in the row's own words (`titleKeyField` / `titleParamsField`, named and behaving as a Listy item's `primaryTextKeyField` /
 * `primaryTextParamsField`): the English and the Italian title, a row without the field, and a key the catalog does not have.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'
import { tableRowValues } from '../widgets/Table/tableRowValues'

import { runOpenDrawer } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const ref = { path: '/call?resource=flexes&name=record' } as ResourceRef
const titleOf = (action: Record<string, unknown>, row: Record<string, unknown> | undefined): unknown => {
  const ctx = { openDrawer: vi.fn(), setLoading: vi.fn() }
  void runOpenDrawer({ id: 'record', resourceRefId: 'record', type: 'openDrawer', ...action } as unknown as WidgetAction & { type: 'openDrawer' }, ref, ctx as unknown as ActionContext, { customPayload: row } as unknown as ActionRuntime)
  return (ctx.openDrawer.mock.calls[0][0] as { title: unknown }).title
}
/* eslint-disable-next-line no-template-curly-in-string -- a row placeholder, not a template literal */
const FIELDS = { title: '${action} ${kind} · ${name}', titleKeyField: 'titleKey', titleParamsField: 'titleParams' }
const ROW = { action: 'Group deleted', kind: 'Group', name: 'team', titleKey: 'test.audit.drawer', titleParams: { code: 'team', target: 'Gruppo' } }

describe('a drawer title from the row\'s own catalog words', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.audit.drawer': '{target} deleted: {code}' })
    i18n.addResources('it', 'translation', { 'test.audit.drawer': '{target} eliminato: {code}' })
    await setLocale('en')
  })

  it('reads in English and in Italian, filled from the row\'s params (object or JSON text)', async () => {
    expect(titleOf(FIELDS, ROW)).toBe('Gruppo deleted: team')
    expect(titleOf(FIELDS, { ...ROW, titleParams: '{"code":"team","target":"Gruppo"}' })).toBe('Gruppo deleted: team')
    await setLocale('it')
    expect(titleOf(FIELDS, ROW)).toBe('Gruppo eliminato: team')
  })

  it('CONTROL: with no key field named, the title is the written one as before', () => {
    expect(titleOf({ title: FIELDS.title }, ROW)).toBe('Group deleted Group · team')
  })

  it('a row without the field keeps the written title', () => {
    expect(titleOf(FIELDS, { action: 'Group deleted', kind: 'Group', name: 'team' })).toBe('Group deleted Group · team')
    expect(titleOf(FIELDS, { ...ROW, titleKey: '  ' })).toBe('Group deleted Group · team')
  })

  it('a key the catalog does not have keeps the written title', () => {
    expect(titleOf(FIELDS, { ...ROW, titleKey: 'app.no.such.key' })).toBe('Group deleted Group · team')
  })

  it('a fired-from-no-row action keeps the written title', () => {
    expect(titleOf({ title: 'Plain', titleKeyField: 'titleKey' }, undefined)).toBe('Plain')
  })

  it('a Table row hands the key and values of its keyed cell, so the drawer reads the cell\'s own words', async () => {
    const tableRow = tableRowValues([{ kind: 'jsonSchemaType', stringValue: 'Group deleted team', stringValueKey: 'test.audit.drawer', stringValueParams: { code: 'team', target: 'Gruppo' }, type: 'string', valueKey: 'action' }] as unknown as Parameters<typeof tableRowValues>[0])
    const fields = { title: 'Written title', titleKeyField: 'actionKey', titleParamsField: 'actionParams' }
    expect(titleOf(fields, tableRow)).toBe('Gruppo deleted: team')
    await setLocale('it')
    expect(titleOf(fields, tableRow)).toBe('Gruppo eliminato: team')
  })
})
