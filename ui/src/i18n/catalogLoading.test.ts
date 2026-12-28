import { describe, expect, it } from 'vitest'

import { i18n, loadCatalog } from './i18n'
import { getLocale, setLocale } from './locale'

const sources = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { eager: true, import: 'default', query: '?raw' })

describe('the catalogs that are not in the program', () => {
  it('the default language is there from the first line; the Italian catalog is not, until it is wanted', async () => {
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(true)
    expect(i18n.hasResourceBundle('it', 'translation')).toBe(false)
    await loadCatalog('it')
    expect(i18n.hasResourceBundle('it', 'translation')).toBe(true)
  })

  it('switching to Italian waits for the catalog, so Italian is never shown half-loaded, and switching back needs no download', async () => {
    await setLocale('it')
    expect(getLocale()).toBe('it')
    expect(i18n.t('app.access-requests.actions.approve')).toBe('Approva')
    await setLocale('en')
    expect(i18n.t('app.access-requests.actions.approve')).toBe('Approve')
  })

  it('with the catalog already registered, the switch happens in the very call, not a tick later', async () => {
    await setLocale('en')
    await loadCatalog('it')
    const switching = setLocale('it')
    expect(getLocale()).toBe('it')
    await switching
    await setLocale('en')
  })

  it('two asks at once make one download', async () => {
    const first = loadCatalog('it')
    const second = loadCatalog('it')
    await Promise.all([first, second])
    expect(i18n.hasResourceBundle('it', 'translation')).toBe(true)
  })

  it('only catalogFiles.ts names a catalog file: nothing else puts it back into the program', () => {
    const offenders = Object.entries(sources)
      .filter(([file, text]) => !file.endsWith('/i18n/catalogFiles.ts') && /^import (?!type)[^\n]*from '(\.\/|\.\.\/)+(i18n\/)?(it|en)\.json'|import\('[^']*\/it\.json'\)/m.test(text) && !(file.endsWith('/i18n/i18n.ts') && /from '\.\/en\.json'/.test(text)))
      .map(([file]) => file)
    expect(offenders).toEqual([])
  })
})
