/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n, setLocale } from '../i18n'
import type { RestActionConfirmation, WidgetAction } from '../types/Widget'

import { fillConfirmationRow, fillRowText, MAX_ALERT_ITEMS, withRowConfirmation } from './confirmationRow'

const confirmation = (over: Partial<RestActionConfirmation> = {}): RestActionConfirmation => ({
  message: 'This removes ${name} from ${meta.ns}.',
  okLabel: 'Delete',
  title: 'Delete ${name}?',
  ...over,
})

describe('row-aware confirmation: placeholders filled from the clicked row', () => {
  it('fills text from the row, including nested paths and numbers', () => {
    expect(fillRowText('${name} in ${meta.ns} (${replicas})', { meta: { ns: 'prod' }, name: 'api', replicas: 3 })).toEqual({ missing: false, text: 'api in prod (3)' })
  })

  it('fills the words, the Params values and the Alert of the confirmation', () => {
    const filled = fillConfirmationRow(confirmation({
      alert: { items: [{ label: '${name}', tag: 'x' }], message: 'm ${name}', messageParams: { who: '${name}' }, type: 'warning' },
      titleKey: 'k.title',
      titleParams: { name: '${name}' },
    }), { meta: { ns: 'prod' }, name: 'api' })
    expect(filled?.title).toBe('Delete api?')
    expect(filled?.message).toBe('This removes api from prod.')
    expect(filled?.titleParams).toEqual({ name: 'api' })
    expect(filled?.alert?.message).toBe('m api')
    expect(filled?.alert?.messageParams).toEqual({ who: 'api' })
    expect(filled?.alert?.items?.[0]?.label).toBe('api')
  })

  it('serves two rows from one definition', () => {
    const one = confirmation()
    expect(fillConfirmationRow(one, { meta: { ns: 'a' }, name: 'first' })?.title).toBe('Delete first?')
    expect(fillConfirmationRow(one, { meta: { ns: 'b' }, name: 'second' })?.title).toBe('Delete second?')
  })

  it('leaves a missing value out of the words rather than printing the placeholder', () => {
    expect(fillConfirmationRow(confirmation(), { name: 'api' })?.message).toBe('This removes api from .')
  })

  it('returns the same object when there is nothing to fill', () => {
    const plain: RestActionConfirmation = { message: 'm', okLabel: 'ok', title: 't' }
    expect(fillConfirmationRow(plain, { name: 'x' })).toBe(plain)
  })

  it('does not touch the Form-filled changes list', () => {
    const filled = fillConfirmationRow(confirmation({ changes: [{ from: '${a}', label: 'L', name: 'n', to: '${b}' }] }), { name: 'x' })
    expect(filled?.changes?.[0]).toMatchObject({ from: '${a}', to: '${b}' })
  })

  it('fills the typed name from the row', () => {
    expect(fillConfirmationRow(confirmation({ typeToConfirm: { value: '${name}' } }), { name: 'api' })?.typeToConfirm?.value).toBe('api')
  })

  it('refuses to build when the typed name cannot be filled or is empty', () => {
    expect(fillConfirmationRow(confirmation({ typeToConfirm: { value: '${name}' } }), { other: 1 })).toBeNull()
    expect(fillConfirmationRow(confirmation({ typeToConfirm: { value: '${name}' } }), { name: '  ' })).toBeNull()
    expect(fillConfirmationRow(confirmation({ typeToConfirm: { value: '' } }), {})).toBeNull()
  })

  it('withRowConfirmation passes other actions through and nulls an unbuildable gate', () => {
    const nav = { id: 'n', type: 'navigate' } as unknown as WidgetAction
    expect(withRowConfirmation(nav, {})).toBe(nav)
    const rest = { confirmation: confirmation({ typeToConfirm: { value: '${name}' } }), headers: [], id: 'r', resourceRefId: 'x', type: 'rest' } as WidgetAction
    expect(withRowConfirmation(rest, {})).toBeNull()
    expect((withRowConfirmation(rest, { meta: { ns: 'a' }, name: 'api' }) as { confirmation: RestActionConfirmation }).confirmation.typeToConfirm?.value).toBe('api')
  })

  it('says a list field the way a person would, never as JSON', () => {
    const say = (tenants: unknown) => fillRowText('${tenants}', { tenants }).text
    expect(say(['a'])).toBe('a')
    expect(say(['a', 'b'])).toBe('a and b')
    expect(say(['a', 'b', 'c'])).toBe('a, b and c')
    expect(say(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c and 2 more')
    expect(say([])).toBe('none')
    expect(fillRowText('${tenants}', { tenants: [{ x: 1 }] }).missing).toBe(true)
  })

  it('uses the Italian conjunction in Italian', async () => {
    const { setLocale } = await import('../i18n')
    await setLocale('it')
    try {
      expect(fillRowText('${t}', { t: ['a', 'b'] }).text).toBe('a e b')
      expect(fillRowText('${t}', { t: ['a', 'b', 'c', 'd'] }).text).toBe('a, b, c e altri 1')
    } finally { await setLocale('en') }
  })
})

describe('row-aware confirmation: the Alert names the objects of the clicked row (itemsFrom)', () => {
  const withList = (over: Partial<NonNullable<RestActionConfirmation['alert']>> = {}) => confirmation({ alert: { itemsFrom: 'blueprints', message: 'These use it.', type: 'warning', ...over } })

  it('lists the names of the row\'s list, one line each, and drops itemsFrom', () => {
    const alert = fillConfirmationRow(withList(), { blueprints: ['web', 'db'], name: 'r' })?.alert
    expect(alert?.items).toEqual([{ label: 'web' }, { label: 'db' }])
    expect(alert).not.toHaveProperty('itemsFrom')
    expect(alert?.message).toBe('These use it.')
  })

  it('serves two rows from one definition, each with its own list', () => {
    const one = withList()
    expect(fillConfirmationRow(one, { blueprints: ['a'], name: 'x' })?.alert?.items).toEqual([{ label: 'a' }])
    expect(fillConfirmationRow(one, { blueprints: ['b', 'c'], name: 'y' })?.alert?.items).toEqual([{ label: 'b' }, { label: 'c' }])
  })

  it('takes objects with a label, an href and a tag, or a JSON text holding such a list', () => {
    const entries = [{ href: '/blueprints/a', label: 'a', tag: 'Ready' }, { label: 'b' }]
    expect(fillConfirmationRow(withList(), { blueprints: entries, name: 'r' })?.alert?.items).toEqual(entries)
    expect(fillConfirmationRow(withList(), { blueprints: JSON.stringify(entries), name: 'r' })?.alert?.items).toEqual(entries)
  })

  it('skips entries that are not a name, and counts the rest of a long list', () => {
    const long = Array.from({ length: MAX_ALERT_ITEMS + 3 }, (_, index) => `bp-${index}`)
    const items = fillConfirmationRow(withList(), { blueprints: [...long, null, {}, ''], name: 'r' })?.alert?.items ?? []
    expect(items).toHaveLength(MAX_ALERT_ITEMS + 1)
    expect(items[0]).toEqual({ label: 'bp-0' })
    expect(items[MAX_ALERT_ITEMS]?.label).toContain('3')
  })

  it('shows a name that looks like a placeholder as it is, never filling it from the row', () => {
    const items = fillConfirmationRow(withList(), { blueprints: ['${name}'], name: 'secret-row-name' })?.alert?.items
    expect(items).toEqual([{ label: '${name}' }])
  })

  it('keeps the Alert without a list when the row has none, or something that is not a list', () => {
    for (const row of [{ name: 'r' }, { blueprints: 'web', name: 'r' }, { blueprints: 3, name: 'r' }, { blueprints: '[not json', name: 'r' }, null]) {
      const alert = fillConfirmationRow(withList(), row)?.alert
      expect(alert?.items).toBeUndefined()
      expect(alert).not.toHaveProperty('itemsFrom')
    }
  })

  it('an Alert that also has items keeps its own', () => {
    const alert = fillConfirmationRow(withList({ items: [{ label: 'fixed' }] }), { blueprints: ['x'], name: 'r' })?.alert
    expect(alert?.items).toEqual([{ label: 'fixed' }])
  })

  it('a confirmation without itemsFrom comes back as the same object', () => {
    const plain = confirmation({ alert: { items: [{ label: 'a' }], message: 'm', type: 'info' }, message: 'no placeholder', title: 'plain' })
    expect(fillConfirmationRow(plain, { blueprints: ['x'] })).toBe(plain)
  })
})

describe('row-aware confirmation: a row entry\'s tag can name a catalog message (tagKey, tagParams)', () => {
  const BUNDLE = 'translation'
  const KEY = 'test.rowtag.compositions'
  const list = (entries: unknown[]) => fillConfirmationRow(confirmation({ alert: { itemsFrom: 'usedBy', message: 'These use it.', type: 'warning' } }), { name: 'r', usedBy: entries })?.alert?.items

  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { [KEY]: '{count, plural, one {# composition} other {# compositions}}' })
    i18n.addResources('it', BUNDLE, { [KEY]: '{count, plural, one {# composizione} other {# composizioni}}' })
  })
  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  it('shows the message in the viewer\'s language, with its plural, and carries only the words', () => {
    expect(list([{ label: 'a', tag: '3 compositions', tagKey: KEY, tagParams: { count: 3 } }, { label: 'b', tag: '1 composition', tagKey: KEY, tagParams: { count: 1 } }]))
      .toEqual([{ label: 'a', tag: '3 compositions' }, { label: 'b', tag: '1 composition' }])
  })

  it('says it in Italian', async () => {
    await setLocale('it')

    expect(list([{ label: 'a', tag: '3 compositions', tagKey: KEY, tagParams: { count: 3 } }])).toEqual([{ label: 'a', tag: '3 composizioni' }])
    expect(list([{ label: 'a', tag: '1 composition', tagKey: KEY, tagParams: { count: 1 } }])).toEqual([{ label: 'a', tag: '1 composizione' }])
  })

  it('a key the catalog does not have, or params that are not whole numbers and texts, fall back to the tag\'s text', () => {
    expect(list([{ label: 'a', tag: 'Ready', tagKey: 'test.rowtag.missing' }])).toEqual([{ label: 'a', tag: 'Ready' }])
    expect(list([{ label: 'a', tag: '3 compositions', tagKey: KEY, tagParams: { count: [3] } }])).toEqual([{ label: 'a', tag: '3 compositions' }])
  })

  it('a tag without a key is as it was, and a key alone (no text) is still resolved', () => {
    expect(list([{ label: 'a', tag: 'Ready' }])).toEqual([{ label: 'a', tag: 'Ready' }])
    expect(list([{ label: 'a', tagKey: KEY, tagParams: { count: 2 } }])).toEqual([{ label: 'a', tag: '2 compositions' }])
  })
})

describe('typeToConfirm.when: the name is asked only for the listed values', () => {
  const gate = confirmation({ message: 'm', title: 't', typeToConfirm: { value: 'api', when: { field: 'replicas', values: ['0'] } } })
  const asks = (row: unknown): boolean => fillConfirmationRow(gate, row)?.typeToConfirm !== undefined

  it('asks for a listed value, as a number or as text', () => {
    expect(asks({ replicas: 0 })).toBe(true)
    expect(asks({ replicas: '0' })).toBe(true)
  })

  it('does not ask for a known value that is not listed, and still confirms', () => {
    expect(asks({ replicas: 3 })).toBe(false)
    expect(fillConfirmationRow(gate, { replicas: 3 })?.title).toBe('t')
  })

  it('asks when the value is missing, empty or not plain: the gate is left out only for a known value', () => {
    for (const row of [undefined, {}, { replicas: '' }, { replicas: null }, { replicas: { a: 1 } }, { replicas: [3] }]) { expect(asks(row)).toBe(true) }
  })

  it('without `when` it always asks', () => {
    expect(fillConfirmationRow(confirmation({ message: 'm', title: 't', typeToConfirm: { value: 'api' } }), { replicas: 3 })?.typeToConfirm).toEqual({ value: 'api' })
  })
})
