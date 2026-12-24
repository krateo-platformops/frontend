import { beforeEach, describe, expect, it } from 'vitest'

import { i18n, setLocale } from '../../i18n'

import { resolveRow, type ItemTemplate } from './itemTemplate'

const template: ItemTemplate = {
  primaryText: '{name}',
  rowVariant: 'card',
  statusNote: '{line}',
  statusNoteKeyField: 'lineKey',
  statusNoteParamsField: 'lineParams',
}

describe('Listy statusNote resolves like descriptionNote', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.status.over': 'Alert back to OK {ago} · waiting for a person' })
    i18n.addResources('it', 'translation', { 'test.status.over': 'Allarme rientrato {ago} · in attesa di una persona' })
    await setLocale('en')
  })

  it('shows the catalog message the item names, filled from its params (object or JSON text)', () => {
    expect(resolveRow(template, { line: 'x', lineKey: 'test.status.over', lineParams: { ago: '5 hours ago' }, name: 'i' }).statusNote).toBe('Alert back to OK 5 hours ago · waiting for a person')
    expect(resolveRow(template, { line: 'x', lineKey: 'test.status.over', lineParams: '{"ago":"1 hour ago"}', name: 'i' }).statusNote).toBe('Alert back to OK 1 hour ago · waiting for a person')
  })

  it('reads in the viewer\'s language', async () => {
    await setLocale('it')
    expect(resolveRow(template, { line: 'x', lineKey: 'test.status.over', lineParams: { ago: '5 ore fa' }, name: 'i' }).statusNote).toBe('Allarme rientrato 5 ore fa · in attesa di una persona')
  })

  it('falls back to its own text where the item has no key or the catalog has no entry; empty when it names none', () => {
    expect(resolveRow(template, { line: 'Alert still firing', name: 'i' }).statusNote).toBe('Alert still firing')
    expect(resolveRow(template, { line: 'Alert still firing', lineKey: 'app.no.such.key', name: 'i' }).statusNote).toBe('Alert still firing')
    expect(resolveRow({ primaryText: '{name}' }, { line: 'x', name: 'i' }).statusNote).toBe('')
  })
})
