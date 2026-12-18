/**
 * `itemTemplate.status.tooltipKeyField` / `tooltipParamsField`: the status glyph's tooltip is a catalog message the item
 * names, in the viewer's language, with `tooltip` as the text where there is no key or the catalog has no entry for it.
 * Unset, the tooltip is the interpolated `tooltip`, as before.
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { i18n, setLocale } from '../../i18n'

import { resolveRow, type ItemTemplate } from './itemTemplate'

const template = (status: Record<string, string>): ItemTemplate => ({ primaryText: '{name}', status: { icon: '{icon}', ...status } })
const tooltipOf = (status: Record<string, string>, item: Record<string, unknown>) => resolveRow(template(status), item).status?.tooltip

describe('status tooltip as a catalog message', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.status.installed': 'Installed · v{version}' })
    i18n.addResources('it', 'translation', { 'test.status.installed': 'Installato · v{version}' })
    await setLocale('en')
  })

  const keyed = { tooltip: '{why}', tooltipKeyField: 'tipKey', tooltipParamsField: 'tipParams' }

  it('reads the message the item names, filled from its params', () => {
    expect(tooltipOf(keyed, { icon: 'check', tipKey: 'test.status.installed', tipParams: { version: '2.2' }, why: 'literal' })).toBe('Installed · v2.2')
  })

  it('takes the params as the JSON text of an object too', () => {
    expect(tooltipOf(keyed, { icon: 'check', tipKey: 'test.status.installed', tipParams: '{"version":"2.3"}', why: 'literal' })).toBe('Installed · v2.3')
  })

  it('reads it in the viewer\'s language', async () => {
    await setLocale('it')
    expect(tooltipOf(keyed, { icon: 'check', tipKey: 'test.status.installed', tipParams: { version: '2.2' }, why: 'literal' })).toBe('Installato · v2.2')
  })

  it('is the template text where the item has no key', () => {
    expect(tooltipOf(keyed, { icon: 'check', why: 'Matched your search' })).toBe('Matched your search')
    expect(tooltipOf(keyed, { icon: 'check', tipKey: '  ', why: 'Matched your search' })).toBe('Matched your search')
  })

  it('is the template text where the catalog has no entry for the key', () => {
    expect(tooltipOf(keyed, { icon: 'check', tipKey: 'test.status.nope', why: 'Matched your search' })).toBe('Matched your search')
  })

  it('is the interpolated `tooltip`, exactly as before, when the fields are unset', () => {
    expect(tooltipOf({ tooltip: '{why}' }, { icon: 'check', tipKey: 'test.status.installed', why: 'Matched your search' })).toBe('Matched your search')
    expect(tooltipOf({}, { icon: 'check' })).toBe('')
  })
})
