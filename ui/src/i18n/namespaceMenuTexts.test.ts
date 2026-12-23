import { describe, expect, it } from 'vitest'

import enCatalog from './en.json'
import itCatalog from './it.json'

import { resolveMessage, setLocale } from '.'

/**
 * Three of the namespace menu's texts are templates the Select fills itself, with a number or a name only it knows
 * (`{count}`, `{standalone}`, `{rest}`). The resolver answers a message's own literal when it needs an argument it was
 * not given, so the catalog writes them with ICU's apostrophe quoting: `'{'count'}'` is the text `{count}`. These
 * cases hold that the viewer's language comes through, with the braces left for the Select.
 */
const KEYS = ['app.portal.namespaces.summary-tenants', 'app.portal.namespaces.summary-with', 'app.portal.namespaces.search'] as const

describe('the namespace menu\'s templates', () => {
  it('reach the Select with their braces, in English', async () => {
    await setLocale('en')
    expect(KEYS.map((key) => resolveMessage(key, { literal: 'literal' }))).toEqual(['{count} tenants', '{standalone} and {rest}', 'Search {count} tenants'])
  })

  it('and in Italian', async () => {
    await setLocale('it')
    expect(KEYS.map((key) => resolveMessage(key, { literal: 'literal' }))).toEqual(['{count} tenant', '{standalone} e {rest}', 'Cerca tra {count} tenant'])
    await setLocale('en')
  })

  it('control: written without the quotes, the same message falls back to its literal', async () => {
    await setLocale('en')
    expect(resolveMessage('app.portal.namespaces.summary-tenants', { literal: 'literal' })).not.toBe('literal')
    expect(String((enCatalog as Record<string, string>)['app.portal.namespaces.summary-tenants']).includes("'{'")).toBe(true)
    expect(String((itCatalog as Record<string, string>)['app.portal.namespaces.summary-with']).includes("'{'")).toBe(true)
  })
})
