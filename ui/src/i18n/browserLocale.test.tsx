// @vitest-environment jsdom
/**
 * A visitor who is not signed in gets their browser's language: `navigator.languages` matched by
 * primary subtag, else English. A signed-in shell is the account's decision, whatever the browser says.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BrowserLocale, localeFromBrowser, readVisitorLocale, VISITOR_LOCALE_KEY } from './browserLocale'
import enCatalog from './en.json'
import itCatalog from './it.json'
import { getLocale, setLocale } from './locale'
import { bootLocale, resetLocaleBoot } from './LocaleBoot'

import { t, useTranslation } from '.'

vi.mock('../context/ConfigContext', () => ({ useConfigContext: () => ({ config: null }) }))

/** The browser's preference list for this test. */
const browserSays = (languages: string[], language = languages[0] ?? '') => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
}

beforeEach(async () => { await setLocale('en') })
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  resetLocaleBoot()
  await setLocale('en')
})

describe('the locale a browser asks for', () => {
  it.each([
    [['it-IT'], 'it'],
    [['it'], 'it'],
    [['IT_it'], 'it'],
    [['en-GB'], 'en'],
    [['fr'], 'en'],
    [['fr', 'it'], 'it'],
    [['fr-FR', 'de', 'it-CH', 'en'], 'it'],
    [[], 'en'],
    [[''], 'en'],
  ])('%j is %s', (languages, expected) => {
    expect(localeFromBrowser(languages)).toBe(expected)
  })
})

describe('a route outside the signed-in shell', () => {
  const KEY = 'app.common.actions.sign-in.description'
  // A component that follows the language, as every widget does (useTranslation).
  const Sentence = () => {
    useTranslation()
    return <p>{t(KEY)}</p>
  }

  it('shows the catalog in the browser\'s language, before the first paint', () => {
    browserSays(['it-IT'])
    render(<BrowserLocale><Sentence /></BrowserLocale>)
    expect(getLocale()).toBe('it')
    expect(document.documentElement.lang).toBe('it')
    expect(screen.getByText(itCatalog[KEY])).toBeTruthy()
    expect(itCatalog[KEY]).not.toBe(enCatalog[KEY])
  })

  it('stays English for a browser language the portal does not have', () => {
    browserSays(['fr'])
    render(<BrowserLocale><Sentence /></BrowserLocale>)
    expect(getLocale()).toBe('en')
    expect(screen.getByText(enCatalog[KEY])).toBeTruthy()
  })

  it('falls back to the one language when the list is empty', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([])
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('it-IT')
    render(<BrowserLocale><Sentence /></BrowserLocale>)
    expect(getLocale()).toBe('it')
  })

  it('stores nothing', () => {
    browserSays(['it-IT'])
    const before = JSON.stringify({ ...localStorage })
    render(<BrowserLocale><Sentence /></BrowserLocale>)
    expect(JSON.stringify({ ...localStorage })).toBe(before)
    expect(sessionStorage.length).toBe(0)
  })
})

describe('the visitor\'s own choice (the language switch on sign-in and public pages)', () => {
  beforeEach(() => { localStorage.clear() })
  afterEach(() => { localStorage.clear() })

  it('wins over the browser\'s language, and is read back', () => {
    browserSays(['en-GB'])
    localStorage.setItem(VISITOR_LOCALE_KEY, 'it')
    expect(readVisitorLocale()).toBe('it')
    render(<BrowserLocale><p>page</p></BrowserLocale>)
    expect(getLocale()).toBe('it')
  })

  it('ignores a stored value that is not a language the portal has', () => {
    browserSays(['it-IT'])
    localStorage.setItem(VISITOR_LOCALE_KEY, 'klingon')
    expect(readVisitorLocale()).toBeUndefined()
    render(<BrowserLocale><p>page</p></BrowserLocale>)
    expect(getLocale()).toBe('it')
  })

  it('draws a Language switch that applies a choice at once and keeps it in this browser only', async () => {
    browserSays(['en-GB'])
    render(<BrowserLocale><p>page</p></BrowserLocale>)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Language' }))
    fireEvent.click(await screen.findByText('Italiano'))
    await vi.waitFor(() => { expect(getLocale()).toBe('it') })
    expect(localStorage.getItem(VISITOR_LOCALE_KEY)).toBe('it')
  })
})

describe('the signed-in shell', () => {
  it('still takes the account\'s language, even with an Italian browser', async () => {
    browserSays(['it-IT'])
    localStorage.setItem('K_user', JSON.stringify({ user: { username: 'ada' } }))
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      apiVersion: 'templates.krateo.io/v1',
      kind: 'RESTAction',
      metadata: { name: 'user-locale' },
      status: { available: true, cmName: 'c', namespace: 'n', orgDefault: '', personal: 'en', state: 'ready' },
    }), { status: 200 })))
    // The visitor's page (Italian from the browser) is left for the shell…
    render(<BrowserLocale><p>login</p></BrowserLocale>)
    expect(getLocale()).toBe('it')
    // …and signing in applies the account's choice over it.
    await bootLocale({ endpoint: '/call?name=user-locale', fetchImpl, snowplowBaseUrl: 'https://snowplow.test', username: 'ada' })
    expect(getLocale()).toBe('en')
    localStorage.clear()
  })
})
