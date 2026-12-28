// @vitest-environment jsdom
/**
 * A line of `lines` has the sibling-key pair its `note` has: `textKey` names a catalog message, `textParams` fills its placeholders, and the
 * literal `text` is the fallback. The key is resolved before the widget sees the data (resolveMessageKeys).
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
  i18n.addResources('en', BUNDLE, { 'test.line.changed': '{count, plural, one {# value changed} other {# values changed}}', 'test.line.plain': 'No difference' })
  i18n.addResources('it', BUNDLE, { 'test.line.changed': '{count, plural, one {# valore cambiato} other {# valori cambiati}}', 'test.line.plain': 'Nessuna differenza' })
})
afterEach(async () => {
  cleanup()
  i18n.removeResourceBundle('en', BUNDLE)
  i18n.removeResourceBundle('it', BUNDLE)
  await setLocale('en')
})

const show = (lines: Record<string, unknown>[]) => {
  const widgetData = resolveMessageKeys({ items: [{ label: 'Diff', lines }] })
  return render(<Descriptions resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={widgetData as never} />)
}

describe('Descriptions lines[].textKey', () => {
  it('shows the catalog text in the viewer\'s language, Italian and English, and the key wins over the literal', async () => {
    await setLocale('it')
    show([{ text: 'No difference', textKey: 'test.line.plain' }])
    expect(screen.getByText('Nessuna differenza')).toBeTruthy()
    expect(screen.queryByText('No difference')).toBeNull()
    cleanup()
    await setLocale('en')
    show([{ text: 'Literal', textKey: 'test.line.plain' }])
    expect(screen.getByText('No difference')).toBeTruthy()
  })

  it('fills the placeholders from textParams, one and many (plural)', async () => {
    await setLocale('it')
    show([{ text: '1 value changed', textKey: 'test.line.changed', textParams: { count: 1 } }, { text: '3 values changed', textKey: 'test.line.changed', textParams: { count: 3 } }])
    expect(screen.getByText('1 valore cambiato')).toBeTruthy()
    expect(screen.getByText('3 valori cambiati')).toBeTruthy()
  })

  it('shows the literal when the catalog has no entry, or the message needs a value it was not given', () => {
    show([{ text: 'Literal line', textKey: 'test.line.missing' }, { text: 'Plural fallback', textKey: 'test.line.changed' }])
    expect(screen.getByText('Literal line')).toBeTruthy()
    expect(screen.getByText('Plural fallback')).toBeTruthy()
  })

  it('a line without a key is shown as written, and its note keeps working beside a keyed text', async () => {
    await setLocale('it')
    show([{ text: 'Plain line' }, { note: 'a note', text: 'x', textKey: 'test.line.plain' }])
    expect(screen.getByText('Plain line')).toBeTruthy()
    expect(screen.getByText('Nessuna differenza')).toBeTruthy()
    expect(screen.getByText('a note')).toBeTruthy()
  })
})
