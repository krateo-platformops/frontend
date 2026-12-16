import { describe, expect, it } from 'vitest'

import type { WidgetAction } from '../../types/Widget'

import { changeText, withResolvedChanges } from './confirmationChanges'

type RestAction = WidgetAction & { type: 'rest' }

const action = (changes?: Array<{ label: string; name: string }>): RestAction => ({
  confirmation: { changes, message: 'This changes the theme.', okLabel: 'Save', title: 'Save the theme?' },
  headers: [],
  id: 'submit',
  resourceRefId: 'ref',
  type: 'rest',
})

describe('changeText', () => {
  it.each([[undefined, ''], [null, ''], ['', ''], ['  #fff  ', '#fff'], [14, '14'], [false, 'false'], [{ a: 1 }, '{"a":1}']])('%j is %j', (value, text) => {
    expect(changeText(value)).toBe(text)
  })
})

describe('changeText: a list reads as words', () => {
  it('joins text and numbers in order, and names an object by its name', () => {
    expect(changeText(['acme', 'globex'])).toBe('acme, globex')
    expect(changeText([1, 2, 3])).toBe('1, 2, 3')
    expect(changeText([{ name: 'acme', namespace: 'a' }, { title: 'Globex' }, { id: 7 }])).toBe('acme, Globex, 7')
  })

  it('leaves out empty items, and an empty list is nothing', () => {
    expect(changeText(['a', '', null, '  ', 'b'])).toBe('a, b')
    expect(changeText([])).toBe('')
  })

  it('CONTROL: an object in a list with no name is its JSON, and a plain object is still its JSON', () => {
    expect(changeText([{ x: 1 }])).toBe('{"x":1}')
    expect(changeText({ a: 1 })).toBe('{"a":1}')
  })

  it('two lists that differ only in a hidden field read alike, so it is no change', () => {
    const resolved = withResolvedChanges(action([{ label: 'Tenants', name: 'tenants' }]), { tenants: [{ name: 'a', uid: '1' }] }, { tenants: [{ name: 'a', uid: '2' }] })
    expect(resolved.confirmation?.changes).toEqual([])
  })
})

describe('withResolvedChanges', () => {
  const entries = [{ label: 'Primary colour', name: 'token.colorPrimary' }, { label: 'Font size', name: 'token.fontSize' }]

  it('fills from and to, and keeps only the entries whose value changed', () => {
    const resolved = withResolvedChanges(action(entries), { 'token.colorPrimary': '#111111', 'token.fontSize': 14 }, { 'token.colorPrimary': '#222222', 'token.fontSize': 14 })

    expect(resolved.confirmation?.changes).toEqual([{ from: '#111111', label: 'Primary colour', name: 'token.colorPrimary', to: '#222222' }])
  })

  it('treats a value that was absent and is now empty as no change, and one that gained a value as a change from nothing', () => {
    const resolved = withResolvedChanges(action(entries), { 'token.fontSize': '' }, { 'token.colorPrimary': '#222222', 'token.fontSize': null })

    expect(resolved.confirmation?.changes).toEqual([{ from: '', label: 'Primary colour', name: 'token.colorPrimary', to: '#222222' }])
  })

  it('reads a dotted name as a path when the values are nested', () => {
    const resolved = withResolvedChanges(action([{ label: 'Primary colour', name: 'token.colorPrimary' }]), { token: { colorPrimary: 'a' } }, { token: { colorPrimary: 'b' } })

    expect(resolved.confirmation?.changes).toEqual([{ from: 'a', label: 'Primary colour', name: 'token.colorPrimary', to: 'b' }])
  })

  it('leaves the rest of the action, and the confirmation\'s other words, as they were', () => {
    const original = action(entries)
    const resolved = withResolvedChanges(original, {}, { 'token.colorPrimary': 'x' })

    expect(resolved).toMatchObject({ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' })
    expect(resolved.confirmation).toMatchObject({ message: 'This changes the theme.', okLabel: 'Save', title: 'Save the theme?' })
    expect(original.confirmation?.changes).toEqual(entries)
  })

  it('CONTROL: an action with no changes (or no confirmation) is returned untouched, the very same object', () => {
    const plain = action(undefined)
    expect(withResolvedChanges(plain, { a: 1 }, { a: 2 })).toBe(plain)
    const noConfirmation = { headers: [], id: 's', resourceRefId: 'r', type: 'rest' } as RestAction
    expect(withResolvedChanges(noConfirmation, {}, { a: 1 })).toBe(noConfirmation)
    const empty = action([])
    expect(withResolvedChanges(empty, {}, { a: 1 })).toBe(empty)
  })
})
