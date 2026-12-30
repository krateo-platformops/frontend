import type { JSONSchema4 } from 'json-schema'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveMessageKeys, setLocale } from '../../i18n'
import type { WidgetAction } from '../../types/Widget'
import { SECRET_MASK } from '../../utils/secretFields'

import { secretFieldsNamedBy, withResolvedFields } from './confirmationFields'
import { createOptionRegistry } from './fieldOptions'

type RestAction = WidgetAction & { type: 'rest' | 'service' }
type Fields = NonNullable<RestAction['confirmation']>['fields']
type Entries = ReadonlyArray<Record<string, unknown>>

afterEach(async () => {
  vi.restoreAllMocks()
  await setLocale('en')
})

// The catalog message "Type {name} to confirm" carries one placeholder, so the title below has a real hole for the answer to fill.
const TITLE_KEY = 'app.common.action-confirmation.type-to-confirm.label'
const LITERAL = 'The chart’s own written title'

const draw = (entries: Entries, extra: Record<string, unknown> = {}): RestAction => {
  const action: RestAction = {
    confirmation: { fields: entries as unknown as Fields, message: 'm', okLabel: 'OK', title: LITERAL, titleKey: TITLE_KEY, ...extra },
    headers: [],
    id: 'share',
    resourceRefId: 'ref',
    type: 'rest',
  }
  return resolveMessageKeys(action)
}

const run = (action: RestAction, schema: JSONSchema4, values: Record<string, unknown>) => withResolvedFields(action, values, { schema })
const titleOf = (action: RestAction): string => action.confirmation?.title ?? ''

// THE SECRET GUARD, first and with its control: the same answer, once in a field that is a secret and once in one that is not.
describe('a secret answer is never read into the dialog', () => {
  const answer = 'hunter2-the-real-secret'
  const schema: JSONSchema4 = {
    properties: {
      auth: { properties: { key: { format: 'password', type: 'string' } }, type: 'object' },
      hidden: { type: 'string', writeOnly: true },
      keys: { items: { format: 'password', type: 'string' }, type: 'array' },
      plain: { type: 'string' },
      secrets: { additionalProperties: { format: 'password', type: 'string' }, type: 'object' },
      token: { format: 'password', type: 'string' },
    },
    type: 'object',
  }

  it('CONTROL: a plain field is read, so the secret cases below are not vacuous', () => {
    const out = run(draw([{ field: 'plain', param: 'name' }]), schema, { plain: answer })
    expect(titleOf(out)).toBe(`Type ${answer} to confirm`)
  })

  it.each([
    ['format: password', 'token', { token: answer }],
    ['writeOnly', 'hidden', { hidden: answer }],
    ['nested, by its path', 'auth.key', { auth: { key: answer } }],
    ['an item of a list of secrets', 'keys', { keys: [answer] }],
  ])('%s is the mask, never the value', (_name, field, values) => {
    const out = run(draw([{ field, param: 'name' }]), schema, values)
    expect(titleOf(out)).toBe(`Type ${SECRET_MASK} to confirm`)
    expect(JSON.stringify(out)).not.toContain(answer)
  })

  it('a secret the schema marks is masked even when the form was handed no secret paths', () => {
    const out = withResolvedFields(draw([{ field: 'token', param: 'name' }]), { token: answer }, { schema })
    expect(JSON.stringify(out)).not.toContain(answer)
  })

  it('a secret path handed in by the widget masks a field the schema does not mark', () => {
    const out = withResolvedFields(draw([{ field: 'plain', param: 'name' }]), { plain: answer }, { schema, secretPaths: [['plain']] })
    expect(titleOf(out)).toBe(`Type ${SECRET_MASK} to confirm`)
    expect(JSON.stringify(out)).not.toContain(answer)
  })

  it('a value under a map of secrets is masked', () => {
    const out = run(draw([{ field: 'secrets.db', param: 'name' }]), schema, { secrets: { db: answer } })
    expect(JSON.stringify(out)).not.toContain(answer)
  })

  it('an empty secret reads as nothing entered, not as a mask that says one was', () => {
    const out = run(draw([{ field: 'token', param: 'name' }]), schema, {})
    expect(titleOf(out)).toBe('Type none to confirm')
  })

  it('the chart test: the fields a confirmation names that are secret', () => {
    expect(secretFieldsNamedBy(schema, [{ field: 'plain' }, { field: 'token' }, { field: 'auth.key' }, { field: 'keys' }])).toEqual(['token', 'auth.key', 'keys'])
  })
})

describe('what each kind of field gives', () => {
  const schema: JSONSchema4 = {
    properties: {
      active: { type: 'boolean' },
      count: { type: 'integer' },
      day: { format: 'date', type: 'string' },
      level: { oneOf: [{ const: 'rw', title: 'open and change' }, { const: 'ro', title: 'open' }], type: 'string' },
      names: { items: { type: 'string' }, type: 'array' },
      note: { type: 'string' },
      rows: { items: { properties: { a: { type: 'string' } }, type: 'object' }, type: 'array' },
      section: { properties: { a: { type: 'string' } }, type: 'object' },
    },
    type: 'object',
  }

  it('text is trimmed and cut to maxLength with an ellipsis', () => {
    expect(titleOf(run(draw([{ field: 'note', param: 'name' }]), schema, { note: '  short  ' }))).toBe('Type short to confirm')
    expect(titleOf(run(draw([{ field: 'note', maxLength: 5, param: 'name' }]), schema, { note: 'abcdefghij' }))).toBe('Type abcd… to confirm')
    expect(titleOf(run(draw([{ field: 'note', param: 'name' }]), schema, { note: 'x'.repeat(200) }))).toContain(`${'x'.repeat(79)}…`)
  })

  it('a choice is its option title, and its stored value only when asked', () => {
    expect(titleOf(run(draw([{ field: 'level', param: 'name' }]), schema, { level: 'rw' }))).toBe('Type open and change to confirm')
    expect(titleOf(run(draw([{ as: 'value', field: 'level', param: 'name' }]), schema, { level: 'rw' }))).toBe('Type rw to confirm')
  })

  it('a list is named in the language’s list format, the first few, then how many more', () => {
    expect(titleOf(run(draw([{ field: 'names', param: 'name' }]), schema, { names: ['shop', 'orders-db', 'billing-api'] }))).toBe('Type shop, orders-db, and billing-api to confirm')
    expect(titleOf(run(draw([{ field: 'names', maxItems: 2, param: 'name' }]), schema, { names: ['a', 'b', 'c', 'd', 'e'] }))).toBe('Type a, b and 3 more to confirm')
  })

  it('a field left empty is the word for none, never a hole', () => {
    expect(titleOf(run(draw([{ field: 'note', param: 'name' }]), schema, { note: '' }))).toBe('Type none to confirm')
    expect(titleOf(run(draw([{ field: 'names', param: 'name' }]), schema, { names: [] }))).toBe('Type none to confirm')
  })

  it('a boolean, a number and a date are in the viewer’s language', async () => {
    expect(titleOf(run(draw([{ field: 'active', param: 'name' }]), schema, { active: true }))).toBe('Type Yes to confirm')
    expect(titleOf(run(draw([{ field: 'count', param: 'name' }]), schema, { count: 12345 }))).toBe('Type 12,345 to confirm')
    expect(titleOf(run(draw([{ field: 'day', param: 'name' }]), schema, { day: '2026-12-24' }))).toBe('Type Dec 24, 2026 to confirm')
    await setLocale('it')
    expect(titleOf(run(draw([{ field: 'names', maxItems: 3, param: 'name' }]), schema, { names: ['negozio', 'ordini-db', 'fatture', 'catalogo', 'magazzino'] }))).toBe('Scrivi negozio, ordini-db, fatture e altri 2 per confermare')
    expect(titleOf(run(draw([{ field: 'names', param: 'name' }]), schema, { names: ['negozio', 'ordini-db', 'fatture'] }))).toBe('Scrivi negozio, ordini-db e fatture per confermare')
    expect(titleOf(run(draw([{ field: 'active', param: 'name' }]), schema, { active: true }))).toBe('Scrivi Sì per confermare')
  })

  it('the answer reaches the message too, and `fields` is not left on the dialog', () => {
    const out = run(draw([{ field: 'note', param: 'name' }]), schema, { note: 'x' })
    expect(out.confirmation?.fields).toBeUndefined()
  })
})

describe('an entry that cannot be filled leaves the written words, with the cause on the console', () => {
  const schema: JSONSchema4 = {
    properties: { note: { type: 'string' }, rows: { items: { properties: { a: { type: 'string' } }, type: 'object' }, type: 'array' }, section: { properties: { a: { type: 'string' } }, type: 'object' } },
    type: 'object',
  }

  it.each([
    ['a field that is not in the form', [{ field: 'nope', param: 'name' }], /not a field of this form/],
    ['a group', [{ field: 'section', param: 'name' }], /is a group/],
    ['a list of objects', [{ field: 'rows', param: 'name' }], /list of objects/],
    ['a reserved placeholder name', [{ field: 'note', param: 'ns' }], /cannot be a placeholder name/],
    ['a name given twice', [{ field: 'note', param: 'name' }, { field: 'note', param: 'name' }], /given twice/],
    ['more than eight', Array.from({ length: 9 }, (_each, at) => ({ field: 'note', param: `p${at}` })), /at most 8 fields/],
  ] as Array<[string, Entries, RegExp]>)('%s', (_name, fields, cause) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const out = run(draw(fields), schema, { note: 'x', rows: [{ a: 'b' }], section: { a: 'b' } })
    expect(titleOf(out)).toBe(LITERAL)
    expect(titleOf(out)).not.toMatch(/\{/)
    expect(error.mock.calls.join(' ')).toMatch(cause)
  })

  it('eight fields are read, one more than that falls back to the general sentence', () => {
    const eight = Array.from({ length: 8 }, (_each, at) => ({ field: 'note', param: at === 0 ? 'name' : `p${at}` }))
    expect(titleOf(run(draw(eight), schema, { note: 'x' }))).toBe('Type x to confirm')
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(titleOf(run(draw([...eight, { field: 'note', param: 'p8' }]), schema, { note: 'x' }))).toBe(LITERAL)
    expect(error.mock.calls.join(' ')).toMatch(/at most 8 fields/)
  })

  it('a name also written by hand is refused, and the hand-written value stays', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const out = run(draw([{ field: 'note', param: 'name' }], { titleParams: { name: 'by hand' } }), schema, { note: 'x' })
    expect(error).toHaveBeenCalled()
    expect(titleOf(out)).toBe('Type by hand to confirm')
  })
})

describe('an action without `fields` is returned as it came', () => {
  it('the same object', () => {
    const plain = { confirmation: { message: 'm', okLabel: 'OK', title: 't' }, headers: [], id: 'a', resourceRefId: 'r', type: 'rest' } as RestAction
    expect(withResolvedFields(plain, {}, {})).toBe(plain)
  })
})

describe('before the submit, the title waits for the answer', () => {
  it('draws the literal, with the key still beside it', () => {
    const drawn = draw([{ field: 'note', param: 'name' }])
    expect(titleOf(drawn)).toBe(LITERAL)
    expect(drawn.confirmation?.titleKey).toBe(TITLE_KEY)
  })
})

describe('a choice that is no longer offered keeps its name when one is known', () => {
  const schema: JSONSchema4 = {
    properties: { many: { items: { type: 'string' }, type: 'array' }, one: { type: 'string' } },
    type: 'object',
  }
  // Both fields list 'a' and 'b', then only 'a'. `named` says whether 'b' was ever shown with its label.
  const registry = (named: boolean) => {
    const out = createOptionRegistry()
    for (const path of [['one'], ['many']]) {
      out.record(path, [{ label: 'app-a', value: 'a' }, ...(named ? [{ label: 'app-x', value: 'b' }] : [])])
      out.setClosed(path, [{ label: 'app-a', value: 'a' }])
    }
    return out
  }
  const said = (field: string, value: unknown, named: boolean) =>
    titleOf(withResolvedFields(draw([{ field, param: 'name' }]), { [field]: value }, { optionLabels: registry(named), schema }))

  it.each([
    ['one', 'b', true, 'Type app-x (no longer available) to confirm'],
    ['many', ['a', 'b'], true, 'Type app-a and app-x (no longer available) to confirm'],
    ['one', 'b', false, 'Type A choice that is no longer available to confirm'],
    ['many', ['a', 'b'], false, 'Type app-a and A choice that is no longer available to confirm'],
  ] as const)('%s = %j, label known: %s', (field, value, named, expected) => {
    expect(said(field, value, named)).toBe(expected)
  })
})
