// @vitest-environment jsdom
/**
 * An item's `note` has the sibling-key pair every other text of the widget has: `noteKey` names a catalog message, `noteParams` fills
 * its placeholders, and the literal `note` is the fallback. The key is resolved before the widget sees the data (resolveMessageKeys).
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
  i18n.addResources('en', BUNDLE, { 'test.note.count': '{count, plural, one {# composition uses it} other {# compositions use it}}', 'test.note.plain': 'Checked just now' })
  i18n.addResources('it', BUNDLE, { 'test.note.count': '{count, plural, one {# composition la usa} other {# composition la usano}}', 'test.note.plain': 'Verificata proprio ora' })
})
afterEach(async () => {
  cleanup()
  i18n.removeResourceBundle('en', BUNDLE)
  i18n.removeResourceBundle('it', BUNDLE)
  await setLocale('en')
})

const show = (items: Record<string, unknown>[], variant?: string) => {
  const widgetData = resolveMessageKeys({ items, variant })
  return render(<Descriptions resourcesRefs={{ items: [] }} uid='n' widget={{} as never} widgetData={widgetData as never} />)
}

describe('Descriptions item noteKey', () => {
  it('shows the catalog text in the viewer\'s language, and the key wins over the literal', async () => {
    await setLocale('it')
    show([{ label: 'State', note: 'Checked right now', noteKey: 'test.note.plain', value: 'Ready' }])
    expect(screen.getByText('Verificata proprio ora')).toBeTruthy()
    expect(screen.queryByText('Checked right now')).toBeNull()
  })

  it('fills the placeholders from noteParams', async () => {
    await setLocale('it')
    show([{ label: 'Used', note: '3 compositions use it', noteKey: 'test.note.count', noteParams: { count: 3 }, value: 'Yes' }])
    expect(screen.getByText('3 composition la usano')).toBeTruthy()
    show([{ label: 'Used', note: 'x', noteKey: 'test.note.count', noteParams: { count: 1 }, value: 'Yes' }], 'form')
    expect(screen.getByText('1 composition la usa')).toBeTruthy()
  })

  it('shows the literal when the catalog has no entry, or the message needs a value it was not given', () => {
    show([{ label: 'A', note: 'Literal note', noteKey: 'test.note.missing', value: 'x' }])
    expect(screen.getByText('Literal note')).toBeTruthy()
    show([{ label: 'B', note: 'Plural fallback', noteKey: 'test.note.count', value: 'y' }])
    expect(screen.getByText('Plural fallback')).toBeTruthy()
  })

  it('does the same for the note under one line of a list', async () => {
    await setLocale('it')
    show([{ label: 'Checks',
      lines: [
        { note: 'Checked right now', noteKey: 'test.note.plain', text: 'Schema' },
        { note: '3 compositions use it', noteKey: 'test.note.count', noteParams: { count: 3 }, text: 'Values' },
        { note: 'Literal line note', text: 'Plain' },
      ] }])
    expect(screen.getByText('Verificata proprio ora')).toBeTruthy()
    expect(screen.getByText('3 composition la usano')).toBeTruthy()
    expect(screen.getByText('Literal line note')).toBeTruthy()
    expect(screen.queryByText('Checked right now')).toBeNull()
  })
})
