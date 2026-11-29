import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { resetMissingKeyWarnings } from './resolve'

import { i18n, resolveMessageKeys } from '.'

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
