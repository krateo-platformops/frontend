/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import enCatalog from './en.json'
import itCatalog from './it.json'
import { resetMissingKeyWarnings } from './resolve'

import { i18n, resolveMessageKeys, setLocale } from '.'

const BUNDLE = 'translation'

describe('resolveMessageKeys: the sibling `<field>Key` rule', () => {
  let warn: MockInstance<typeof console.warn>

  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { 'a.deep': 'Deep text', 'a.item': 'Item text', 'a.title': 'Blueprints' })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    i18n.removeResourceBundle('en', BUNDLE)
    warn.mockRestore()
  })

  it('replaces the literal with the catalog text and does not pass the key on', () => {
    const out = resolveMessageKeys({ title: 'literal', titleKey: 'a.title', variant: 'x' })
    expect(out).toEqual({ title: 'Blueprints', variant: 'x' })
    expect(out).not.toHaveProperty('titleKey')
  })

  it('keeps the words of a waiting `ops` entry whose parameters hold a ${…} for the moment they are read, like a `mustHold` message', () => {
    const wait = { message: 'lit', messageKey: 'a.deep', messageParams: { count: '${ .read.left }' } }
    const out = resolveMessageKeys({ actions: { rest: [{ ops: [{ await: wait }] }] } })
    expect(out).toEqual({ actions: { rest: [{ ops: [{ await: wait }] }] } })
    const plain = resolveMessageKeys({ actions: { rest: [{ ops: [{ await: { message: 'lit', messageKey: 'a.deep' } }] }] } })
    expect(plain).toEqual({ actions: { rest: [{ ops: [{ await: { message: 'Deep text' } }] }] } })
  })

  it('works at any depth, through nested objects and arrays', () => {
    const out = resolveMessageKeys({
      actions: { rest: [{ confirmation: { alert: { message: 'lit', messageKey: 'a.deep' } } }] },
      items: [{ label: 'x', labelKey: 'a.item' }, { label: 'plain' }],
    })
    expect(out).toEqual({
      actions: { rest: [{ confirmation: { alert: { message: 'Deep text' } } }] },
      items: [{ label: 'Item text' }, { label: 'plain' }],
    })
    expect(JSON.stringify(out)).not.toContain('Key')
  })

  it('does not depend on the order of the key and its literal in the object', () => {
    expect(resolveMessageKeys({ title: 'literal', titleKey: 'a.title' })).toEqual({ title: 'Blueprints' })
    expect(resolveMessageKeys({ title: 'literal', titleKey: 'a.title' })).toEqual({ title: 'Blueprints' })
  })

  it('keeps the literal when the key has no entry, and shows the key when there is no literal either', () => {
    expect(resolveMessageKeys({ title: 'Kept', titleKey: 'a.missing' })).toEqual({ title: 'Kept' })
    expect(warn).not.toHaveBeenCalled()
    expect(resolveMessageKeys({ titleKey: 'a.missing' }, 'Card @ p')).toEqual({ title: 'a.missing' })
    expect(warn).toHaveBeenCalledOnce()
  })

  it('does not take a `*Key` field for a message key when its stem is data, not text', () => {
    // valueKey / bodyKey / parentKey / selectedKey are real fields of existing widgets.
    const tableColumn = { title: 'Name', valueKey: 'metadata.name' }
    expect(resolveMessageKeys(tableColumn)).toBe(tableColumn)
    const odd = { value: { nested: true }, valueKey: 'a.title' }
    expect(resolveMessageKeys(odd)).toBe(odd)
    const empty = { title: 'x', titleKey: '' }
    expect(resolveMessageKeys(empty)).toBe(empty)
  })

  it('returns the SAME reference for a tree with no key, so a widget that has not adopted keys is untouched', () => {
    const tree = { a: [{ b: 'c' }, 1, null], d: { flag: true }, title: 'T' }
    expect(resolveMessageKeys(tree)).toBe(tree)
    expect(resolveMessageKeys('text')).toBe('text')
    expect(resolveMessageKeys(undefined)).toBeUndefined()
  })

  it('shares the untouched branches of a tree it did change', () => {
    const untouched = { big: [1, 2, 3] }
    const input = { keep: untouched, title: 'x', titleKey: 'a.title' }
    const out = resolveMessageKeys(input)
    expect(out.keep).toBe(untouched)
    expect(input).toHaveProperty('titleKey')
  })
})

describe('resolveMessageKeys: the `<field>Params` sibling', () => {
  const PLURAL_EN = '{count, plural, one {# kind} other {# kinds}}'
  let warn: MockInstance<typeof console.warn>

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'p.greet': 'Hello {name}', 'p.kinds': PLURAL_EN, 'p.plain': 'No params here' })
    i18n.addResources('it', BUNDLE, { 'p.greet': 'Ciao {name}', 'p.kinds': '{count, plural, one {# tipo} other {# tipi}}' })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    warn.mockRestore()
    await setLocale('en')
  })

  it('fills the message in English and consumes the params with the key', () => {
    const out = resolveMessageKeys({ label: 'Hello', labelKey: 'p.greet', labelParams: { name: 'Ada' } })
    expect(out).toEqual({ label: 'Hello Ada' })
    expect(out).not.toHaveProperty('labelParams')
  })

  it('applies the catalog plural of the language in force', async () => {
    const tree = (count: number) => ({ title: `${count} kinds`, titleKey: 'p.kinds', titleParams: { count } })
    expect(resolveMessageKeys(tree(1))).toEqual({ title: '1 kind' })
    expect(resolveMessageKeys(tree(46))).toEqual({ title: '46 kinds' })
    await setLocale('it')
    expect(resolveMessageKeys(tree(1))).toEqual({ title: '1 tipo' })
    expect(resolveMessageKeys(tree(46))).toEqual({ title: '46 tipi' })
  })

  it('works inside an open array item, beside other keys', async () => {
    await setLocale('it')
    const out = resolveMessageKeys({ dataSource: [{ detail: 'x', detailKey: 'p.kinds', detailParams: { count: 3 }, id: 'a' }] })
    expect(out).toEqual({ dataSource: [{ detail: '3 tipi', id: 'a' }] })
  })

  it('resolves a key that has no params as before', () => {
    expect(resolveMessageKeys({ label: 'lit', labelKey: 'p.plain' })).toEqual({ label: 'No params here' })
  })

  it('falls back to the literal, not to a blank or a throw, when a param the message needs is missing', () => {
    const out = resolveMessageKeys({ label: 'Hello there', labelKey: 'p.greet', labelParams: { other: 1 } })
    expect(out).toEqual({ label: 'Hello there' })
  })

  it('leaves a `*Params` field alone when there is no key beside it', () => {
    const tree = { label: 'x', labelParams: { name: 'Ada' } }
    expect(resolveMessageKeys(tree)).toBe(tree)
  })

  it('drops a nested param value and keeps the scalars', () => {
    const out = resolveMessageKeys({ label: 'x', labelKey: 'p.greet', labelParams: { name: 'Ada', nested: { a: 1 } } })
    expect(out).toEqual({ label: 'Hello Ada' })
  })
})

describe('resolveMessageKeys: a Table cell\'s `stringValueKey` and `stringValueParams`', () => {
  const cell = { kind: 'jsonSchemaType', stringValue: 'User ada', stringValueKey: 'cell.subject', stringValueParams: { name: 'ada' }, type: 'string', valueKey: 'subject' }
  const row = [cell, { kind: 'jsonSchemaType', stringValue: 'Ready', stringValueKey: 'cell.ready', type: 'string', valueKey: 'state' }, { kind: 'jsonSchemaType', stringValue: 'my-pod-7d', type: 'string', valueKey: 'name' }]

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'cell.ready': 'Ready', 'cell.subject': 'User {name}' })
    i18n.addResources('it', BUNDLE, { 'cell.ready': 'Pronto', 'cell.subject': 'Utente {name}' })
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  it('translates a keyed cell in a row, fills its params, and leaves a data cell alone', async () => {
    await setLocale('it')
    const out = resolveMessageKeys({ dataSource: [row] }).dataSource as Array<Array<Record<string, unknown>>>
    expect(out[0].map((entry) => entry.stringValue)).toEqual(['Utente ada', 'Pronto', 'my-pod-7d'])
    expect(JSON.stringify(out)).not.toMatch(/stringValue(Key|Params)/)
    expect(out[0][0].valueKey).toBe('subject')
  })

  it('reads the English entry in English', () => {
    const out = resolveMessageKeys({ dataSource: [row] }).dataSource as Array<Array<Record<string, unknown>>>
    expect(out[0].map((entry) => entry.stringValue)).toEqual(['User ada', 'Ready', 'my-pod-7d'])
  })

  it('keeps a cell without a key exactly as it was', () => {
    const plain = { dataSource: [[row[2]]] }
    expect(resolveMessageKeys(plain)).toBe(plain)
  })
})

describe('resolveMessageKeys: a Table meter cell\'s `labelKey` and `labelParams`', () => {
  const meter = { kind: 'meter', label: 'Installed, 2 of 3 resources ready', labelKey: 'cell.meter', labelParams: { ready: 2, total: 3 }, stringValue: '66', valueKey: 'status' }

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'cell.meter': 'Installed, {ready} of {total} resources ready' })
    i18n.addResources('it', BUNDLE, { 'cell.meter': 'Installata, {ready} risorse su {total} pronte' })
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  it('writes the reading in the person\'s language, with its counts, and leaves the percent alone', async () => {
    await setLocale('it')
    const out = resolveMessageKeys({ dataSource: [[meter]] }).dataSource as Array<Array<Record<string, unknown>>>
    expect(out[0][0].label).toBe('Installata, 2 risorse su 3 pronte')
    expect(out[0][0].stringValue).toBe('66')
    expect(JSON.stringify(out)).not.toMatch(/labelKey|labelParams/)
  })

  it('falls back to the literal when the catalog has no entry for the key', () => {
    const out = resolveMessageKeys({ dataSource: [[{ ...meter, labelKey: 'cell.not-there' }]] }).dataSource as Array<Array<Record<string, unknown>>>
    expect(out[0][0].label).toBe('Installed, 2 of 3 resources ready')
  })
})

describe('resolveMessageKeys: a Menu item\'s `groupKey`', () => {
  const items = [
    { group: 'Operations', groupKey: 'app.portal.nav-group.operations', label: 'Incidents', order: 1 },
    { group: 'Operations', groupKey: 'app.portal.nav-group.operations', label: 'Alerts', order: 2 },
    { group: 'Observability', groupKey: 'app.portal.nav-group.observability', label: 'Logs', order: 3 },
    { group: 'Custom section', label: 'Own page', order: 4 },
  ]

  // The suites above empty the bundles; this one reads the real catalogs.
  beforeEach(() => {
    i18n.addResources('en', BUNDLE, enCatalog)
    i18n.addResources('it', BUNDLE, itCatalog)
  })

  afterEach(async () => { await setLocale('en') })

  it('names the heading in Italian from the catalog, the same text for every entry of a group', async () => {
    await setLocale('it')
    const out = resolveMessageKeys({ items }).items as Array<{ group: string }>
    expect(out.map((item) => item.group)).toEqual(['Operazioni', 'Operazioni', 'Osservabilità', 'Custom section'])
    expect(JSON.stringify(out)).not.toContain('groupKey')
  })

  it('keeps the English heading in English, and a group with no key as written', () => {
    const out = resolveMessageKeys({ items }).items as Array<{ group: string }>
    expect(out.map((item) => item.group)).toEqual(['Operations', 'Operations', 'Observability', 'Custom section'])
  })
})

describe('resolveMessageKeys: the sibling `<field>Locales` rule', () => {
  afterEach(async () => { await setLocale('en') })

  const tree = { title: 'English text', titleLocales: { en: 'English text', it: 'Testo italiano' }, variant: 'x' }

  it('takes the viewer\'s locale entry, and does not pass the map on', async () => {
    await setLocale('it')
    const out = resolveMessageKeys(tree)
    expect(out).toEqual({ title: 'Testo italiano', variant: 'x' })
    expect(out).not.toHaveProperty('titleLocales')
  })

  it('falls back to English when the viewer\'s locale has no entry', async () => {
    await setLocale('it')
    expect(resolveMessageKeys({ title: 'lit', titleLocales: { en: 'Only English' } })).toEqual({ title: 'Only English' })
  })

  it('falls back to the literal when the map holds neither', async () => {
    await setLocale('it')
    expect(resolveMessageKeys({ title: 'the literal', titleLocales: { fr: 'Texte' } })).toEqual({ title: 'the literal' })
  })

  it('works at any depth, as a JSON string schema is walked', async () => {
    await setLocale('it')
    expect(resolveMessageKeys({ properties: { agree: { title: 'en', titleLocales: { it: 'it' } } } })).toEqual({ properties: { agree: { title: 'it' } } })
  })

  it('leaves a field that is not translatable alone', () => {
    const tree2 = { variantLocales: { en: 'x' } }
    expect(resolveMessageKeys(tree2)).toBe(tree2)
  })

  it('lets a catalog key beat a map on one field', () => {
    i18n.addResources('en', BUNDLE, { 'a.k': 'From the catalog' })
    expect(resolveMessageKeys({ title: 'lit', titleKey: 'a.k', titleLocales: { en: 'map' } })).toEqual({ title: 'From the catalog', titleLocales: { en: 'map' } })
    i18n.removeResourceBundle('en', BUNDLE)
  })

  it('picks the phrase of a Form checkbox link per locale, so it is found inside that locale\'s label', async () => {
    const form = {
      checkboxes: [{ link: { href: 'https://example.test/p', text: 'privacy policy', textLocales: { en: 'privacy policy', it: 'informativa sulla privacy' } }, name: 'agree' }],
    }
    await setLocale('it')
    expect(resolveMessageKeys(form).checkboxes[0].link).toEqual({ href: 'https://example.test/p', text: 'informativa sulla privacy' })
    await setLocale('en')
    expect(resolveMessageKeys(form).checkboxes[0].link.text).toBe('privacy policy')
    // a locale with no entry reads English
    expect(resolveMessageKeys({ link: { text: 'lit', textLocales: { en: 'privacy policy' } } }, undefined).link.text).toBe('privacy policy')
  })
})

describe('resolveMessageKeys: a keyed sentence that needs params the CR did not send', () => {
  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { 'consent.title': 'I agree that {operator} may process my data.' })
    resetMissingKeyWarnings()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    i18n.removeResourceBundle('en', BUNDLE)
    vi.restoreAllMocks()
  })

  it('keeps the CR\'s literal beside the key when `titleParams` is absent, and fills the sentence when it is sent', () => {
    expect(resolveMessageKeys({ title: 'I agree to the terms.', titleKey: 'consent.title' })).toEqual({ title: 'I agree to the terms.' })
    expect(resolveMessageKeys({ title: 'I agree to the terms.', titleKey: 'consent.title', titleParams: { operator: 'Acme' } })).toEqual({ title: 'I agree that Acme may process my data.' })
  })
})

describe('resolveMessageKeys: a Table cell tooltip', () => {
  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { 'a.cellTip': 'Waiting for {who}' })
  })

  afterEach(() => {
    i18n.removeResourceBundle('en', BUNDLE)
  })

  it('takes the catalog text from tooltipKey with tooltipParams, and keeps the literal when there is no key', () => {
    const out = resolveMessageKeys({ dataSource: [[{ tooltip: 'lit', tooltipKey: 'a.cellTip', tooltipParams: { who: 'an admin' }, valueKey: 'a' }, { tooltip: 'plain', valueKey: 'b' }]] })
    expect(out.dataSource[0][0]).toEqual({ tooltip: 'Waiting for an admin', valueKey: 'a' })
    expect(out.dataSource[0][1]).toEqual({ tooltip: 'plain', valueKey: 'b' })
  })
})

describe('resolveMessageKeys: a Descriptions item\'s `valueKey` and `valueParams`', () => {
  const items = [
    { label: 'Fires when', value: 'Fires when errors exceed 5', valueKey: 'item.fires', valueParams: { count: 5 } },
    { label: 'Name', value: 'plain text' },
  ]

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { 'item.fires': 'Fires when errors exceed {count}' })
    i18n.addResources('it', BUNDLE, { 'item.fires': 'Scatta quando gli errori superano {count}' })
    await setLocale('en')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  it('translates a keyed value, fills its params and drops the key and the params', async () => {
    await setLocale('it')
    const out = resolveMessageKeys({ items }).items
    expect(out.map((item) => item.value)).toEqual(['Scatta quando gli errori superano 5', 'plain text'])
    expect(JSON.stringify(out)).not.toMatch(/valueKey|valueParams/)
  })

  it('a Table column keeps its `valueKey` data path, with no `value` beside it', () => {
    const column = { title: 'Name', valueKey: 'metadata.name' }
    expect(resolveMessageKeys({ columns: [column] }).columns[0]).toBe(column)
  })

  it('a `valueKey` beside a `value` that is not a string is left alone', () => {
    const odd = { value: { nested: true }, valueKey: 'a.title' }
    expect(resolveMessageKeys({ x: odd }).x).toBe(odd)
  })
})

describe('a causeLinks entry\'s label by key, in Italian', () => {
  afterEach(async () => { await setLocale('en') })

  it('is the catalog text with the placeholders left for the refusal to fill', async () => {
    i18n.addResources('it', BUNDLE, { 'test.cause.declared': 'Dichiarato da {name} in {namespace}' })
    await setLocale('it')
    /* eslint-disable no-template-curly-in-string -- `${name}` is the placeholder syntax under test */
    const entry = { label: 'Declared by ${name} in ${namespace}', labelKey: 'test.cause.declared', labelParams: { name: '${name}', namespace: '${namespace}' }, parts: ['namespace', 'name'], path: '/o/${namespace}/${name}', reason: 'K', split: '/' }
    const out = resolveMessageKeys({ causeLinks: [entry] })
    expect(out.causeLinks[0].label).toBe('Dichiarato da ${name} in ${namespace}')
    /* eslint-enable no-template-curly-in-string */
    expect(out.causeLinks[0]).not.toHaveProperty('labelKey')
    i18n.removeResourceBundle('it', BUNDLE)
  })
})
