/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
import { describe, expect, it } from 'vitest'

import type { RestActionConfirmation, WidgetAction } from '../types/Widget'

import { fillConfirmationRow, fillRowText, withRowConfirmation } from './confirmationRow'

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
