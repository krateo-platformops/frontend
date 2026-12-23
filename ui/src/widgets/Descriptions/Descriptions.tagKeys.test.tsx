// @vitest-environment jsdom
/**
 * An item's `tags` take a list of catalog keys, `tagKeys`, in the same order: `tagKeys[i]` names the message for `tags[i]`, and the
 * literal at that position stays the fallback. It works without the widget knowing: the list is resolved before the widget sees it.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import Descriptions from './Descriptions'

const BUNDLE = 'translation'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => {
  i18n.addResources('en', BUNDLE, { 'test.tag.ready': 'Ready', 'test.tag.waiting': 'Waiting' })
  i18n.addResources('it', BUNDLE, { 'test.tag.ready': 'Pronto', 'test.tag.waiting': 'In attesa' })
})
afterEach(async () => {
  cleanup()
  i18n.removeResourceBundle('en', BUNDLE)
  i18n.removeResourceBundle('it', BUNDLE)
  await setLocale('en')
})

const show = (item: Record<string, unknown>) => {
  const widgetData = resolveMessageKeys({ items: [{ label: 'State', ...item }] })
  return render(<Descriptions resourcesRefs={{ items: [] }} uid='t' widget={{} as never} widgetData={widgetData as never} />)
}
const tagTexts = () => Array.from(document.querySelectorAll('.ant-tag')).map((tag) => tag.textContent)

describe('Descriptions item tagKeys', () => {
  it('shows each tag in the viewer’s language, in order (Italian)', async () => {
    await setLocale('it')
    show({ tagKeys: ['test.tag.ready', 'test.tag.waiting'], tags: ['Ready', 'Waiting'] })
    expect(tagTexts()).toEqual(['Pronto', 'In attesa'])
  })

  it('shows the English catalog text in English', () => {
    show({ tagKeys: ['test.tag.ready', 'test.tag.waiting'], tags: ['literal one', 'literal two'] })
    expect(tagTexts()).toEqual(['Ready', 'Waiting'])
  })

  it('a position with no entry in the catalog falls back to its text in tags, the others still resolve', async () => {
    await setLocale('it')
    show({ tagKeys: ['test.tag.ready', 'test.tag.missing'], tags: ['Ready', 'Custom tag'] })
    expect(tagTexts()).toEqual(['Pronto', 'Custom tag'])
  })

  it('an empty key falls back to the literal at its position', async () => {
    await setLocale('it')
    show({ tagKeys: ['', 'test.tag.waiting'], tags: ['Plain', 'Waiting'] })
    expect(tagTexts()).toEqual(['Plain', 'In attesa'])
  })

  it('fewer keys than tags: the later tags keep their text', async () => {
    await setLocale('it')
    show({ tagKeys: ['test.tag.ready'], tags: ['Ready', 'Second', 'Third'] })
    expect(tagTexts()).toEqual(['Pronto', 'Second', 'Third'])
  })

  it('more keys than tags: the extra keys are not dropped, they show their catalog text', async () => {
    await setLocale('it')
    show({ tagKeys: ['test.tag.ready', 'test.tag.waiting'], tags: ['Ready'] })
    expect(tagTexts()).toEqual(['Pronto', 'In attesa'])
  })

  it('no tagKeys: tags are shown exactly as written, and the data keeps its identity', () => {
    const data = { items: [{ label: 'State', tags: ['Ready', 'Waiting'] }] }
    expect(resolveMessageKeys(data)).toBe(data)
    show({ tags: ['Ready', 'Waiting'] })
    expect(tagTexts()).toEqual(['Ready', 'Waiting'])
  })

  it('the widget is not handed tagKeys', () => {
    const resolved = resolveMessageKeys({ items: [{ tagKeys: ['test.tag.ready'], tags: ['x'] }] })
    expect(resolved.items[0]).toEqual({ tags: ['Ready'] })
  })

  it('only the list fields named for it: a Keys field elsewhere is left alone', () => {
    const data = { items: [{ lines: ['a'], lineKeys: ['test.tag.ready'] }] }
    expect(resolveMessageKeys(data)).toBe(data)
  })
})
