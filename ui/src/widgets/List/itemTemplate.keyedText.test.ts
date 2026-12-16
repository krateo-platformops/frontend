import { beforeEach, describe, expect, it } from 'vitest'

import { i18n, setLocale } from '../../i18n'

import { resolveRow, type ItemTemplate } from './itemTemplate'

const template: ItemTemplate = {
  description: 'Installs {name}',
  descriptionKeyField: 'descKey',
  descriptionParamsField: 'descParams',
  primaryText: '{name}',
  primaryTextKeyField: 'nameKey',
  subPrimaryText: '{state}',
  subPrimaryTextKeyField: 'stateKey',
  subPrimaryTextParamsField: 'stateParams',
}

describe('Listy per-item catalog keys', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.item.install': 'Install', 'test.item.state': '{count, plural, one {# kind} other {# kinds}} ready' })
    i18n.addResources('it', 'translation', { 'test.item.install': 'Installa', 'test.item.state': '{count, plural, one {# tipo} other {# tipi}} pronti' })
    await setLocale('en')
  })

  it('shows the catalog message the item names, filled from its params (object or JSON text)', () => {
    const row = resolveRow(template, { name: 'pg', nameKey: 'test.item.install', stateKey: 'test.item.state', stateParams: { count: 2 } })
    expect(row.primaryText).toBe('Install')
    expect(row.subPrimaryText).toBe('2 kinds ready')
    expect(resolveRow(template, { stateKey: 'test.item.state', stateParams: '{"count":1}' }).subPrimaryText).toBe('1 kind ready')
  })

  it('reads in the viewer\'s language', async () => {
    await setLocale('it')
    expect(resolveRow(template, { name: 'pg', nameKey: 'test.item.install' }).primaryText).toBe('Installa')
    expect(resolveRow(template, { stateKey: 'test.item.state', stateParams: { count: 2 } }).subPrimaryText).toBe('2 tipi pronti')
  })

  it('falls back to the slot\'s own text where the item has no key, a blank one, or the catalog has no entry', () => {
    expect(resolveRow(template, { name: 'pg' }).primaryText).toBe('pg')
    expect(resolveRow(template, { name: 'pg', nameKey: '  ' }).primaryText).toBe('pg')
    expect(resolveRow(template, { name: 'pg', nameKey: 'no.such.key' }).primaryText).toBe('pg')
    expect(resolveRow(template, { name: 'pg', state: 'raw', stateKey: 'test.item.state' }).subPrimaryText).toBe('raw')
  })

  it('the description is keyed the same way', () => {
    expect(resolveRow(template, { descKey: 'test.item.install', name: 'pg' }).description).toBe('Install')
    expect(resolveRow(template, { name: 'pg' }).description).toBe('Installs pg')
  })

  it('a template without the fields is unchanged', () => {
    expect(resolveRow({ primaryText: '{name}' }, { name: 'pg', nameKey: 'test.item.install' }).primaryText).toBe('pg')
  })
})
