import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * AN INSTALLATION CHOOSES WHAT IT CALLS ITS CUSTOMERS: "tenant" (the default) or "organization" (portal chart value `tenancy.word`).
 * The word is never put into a sentence by a placeholder, because Italian needs the article and the number with it ("le organizzazioni",
 * "tutte", "un’organizzazione"). Every sentence that says "tenant" has a SECOND key, `<key>-organization`, in both languages, and a chart
 * picks the key (and its English literal) by the setting. The old key and its text never change: a released text is never edited.
 *
 * What this refuses: a new sentence with "tenant" and no counterpart (a customer of an installation that says "organization" would read
 * "tenant" in the middle of it), a counterpart that still says "tenant", and a counterpart whose arguments differ from the original's.
 * The words are looked for in the text WITHOUT its simple placeholders: `{tenants}` is a parameter's name (the list of customers), not a word shown.
 */
const WORD = /tenant/i

/**
 * Where "tenant" does NOT name the platform's customer. Each key has a reason; a key listed here has no `-organization` twin (a twin would
 * turn a namespace into an organization), has to exist in both catalogs, and is left out of the twin rule below.
 */
const NAMESPACE_MEANING: Record<string, string> = {
  'app.tag-governance.filters.scope-chosen': 'tenant means a namespace that carries the tenant label, not the platform’s customer',
  'app.tag-governance.filters.scope-tenants': 'tenant means a namespace that carries the tenant label, not the platform’s customer',
  'app.tag-governance.policy-form.scope-description': 'tenant means a namespace that carries the tenant label, not the platform’s customer',
  'app.tag-governance.policy-form.scope-namespaces-description': 'tenant means a namespace that carries the tenant label, not the platform’s customer',
}
const catalogs: [string, Record<string, string>][] = [['en', en], ['it', it_]]

/** The message as a person reads it: simple placeholders (`{name}`) removed; the words inside a plural or select branch stay. */
const visible = (message: string): string => message.replace(/\{\w+\}/g, '')

/** The names of the message's arguments, plural and select ones included, sorted and unique. */
const argumentsOf = (message: string): string[] => [...new Set([...message.matchAll(/\{(\w+)\s*[,}]/g)].map((match) => match[1]))].sort()

const sayingTenant = (catalog: Record<string, string>): string[] =>
  Object.keys(catalog).filter((key) => !key.endsWith('-organization') && !(key in NAMESPACE_MEANING) && WORD.test(visible(catalog[key])))

describe.each(catalogs)('the %s catalog and the customers’ word', (_locale, catalog) => {
  it('gives every sentence that says "tenant" a `-organization` counterpart', () => {
    expect(sayingTenant(en).filter((key) => !(`${key}-organization` in catalog))).toEqual([])
  })

  it('has no counterpart that still says "tenant", or whose arguments differ from the original', () => {
    const pairs = sayingTenant(en).filter((key) => `${key}-organization` in catalog)
    expect(pairs.filter((key) => WORD.test(visible(catalog[`${key}-organization`])))).toEqual([])
    expect(pairs.filter((key) => argumentsOf(catalog[`${key}-organization`]).join() !== argumentsOf(catalog[key]).join())).toEqual([])
  })

  it('has no `-organization` key without an original', () => {
    const orphans = Object.keys(catalog).filter((key) => key.endsWith('-organization') && !(key.slice(0, -'-organization'.length) in catalog))
    expect(orphans).toEqual([])
  })
})

describe('the Italian counterparts', () => {
  it('exist wherever the English ones do', () => {
    const missing = Object.keys(en).filter((key) => key.endsWith('-organization') && !(key in it_))
    expect(missing).toEqual([])
  })
})

describe.each(catalogs)('the %s catalog and the texts where "tenant" means a namespace', (_locale, catalog) => {
  it('has every listed key, and none has an `-organization` twin', () => {
    const keys = Object.keys(NAMESPACE_MEANING)
    expect(keys.filter((key) => !(key in catalog))).toEqual([])
    expect(keys.filter((key) => `${key}-organization` in catalog)).toEqual([])
  })
})
