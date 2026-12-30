// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { applyFavicon, applyIconHref, FAVICON_FILES, savedIconHref, useLicenceFavicon } from './favicon'
import { licensedByConfig } from './licence'

const UI = join(__dirname, '..', '..', '..')

/** The <link> tags index.html ships, so the test swaps the real ones. */
const indexIconLinks = (): string =>
  (readFileSync(join(UI, 'index.html'), 'utf8').match(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g) ?? []).join('')

const hrefs = () => [...document.head.querySelectorAll('link')].map((link) => link.getAttribute('href'))

describe('the tab icon', () => {
  beforeEach(() => {
    document.head.innerHTML = indexIconLinks()
  })

  it('starts on a symbol that is nobody\'s, inside index.html: the settings say whose portal it is', () => {
    expect(hrefs()).toHaveLength(3)
    for (const href of hrefs()) { expect(href).toMatch(/^data:image\/(svg\+xml|png)/) }
  })

  it('leaves it alone until the settings are read', () => {
    const before = hrefs()
    const { rerender } = renderHook(({ api }: { api?: Record<string, string> }) => { useLicenceFavicon(api) }, { initialProps: {} })
    expect(hrefs()).toEqual(before)
    rerender({ api: {} })
    expect(hrefs()).toEqual(['/favicon.svg', '/favicon.png', '/apple-touch-icon.png'])
  })

  it('swaps every link to the Agentiko files, and back', () => {
    applyFavicon('agentiko')
    expect(hrefs()).toEqual(['/favicon-agentiko.svg', '/favicon-agentiko.png', '/apple-touch-icon-agentiko.png'])
    applyFavicon('krateo')
    expect(hrefs()).toEqual(['/favicon.svg', '/favicon.png', '/apple-touch-icon.png'])
  })

  it('keeps the type and sizes of each link', () => {
    applyFavicon('agentiko')
    const png = document.head.querySelector('link[type="image/png"]')
    expect(png?.getAttribute('sizes')).toBe('64x64')
  })

  it('ships every file it points at', () => {
    for (const files of Object.values(FAVICON_FILES)) {
      for (const path of Object.values(files)) {
        expect(() => readFileSync(join(UI, 'public', path))).not.toThrow()
      }
    }
  })
})

describe('licensedByConfig', () => {
  it('is licensed with an endpoint and no AVAILABLE flag', () => {
    expect(licensedByConfig({ AGENTIKO_API_BASE_URL: 'http://agent' })).toBe(true)
  })

  it('is not licensed when the installer says AVAILABLE=false', () => {
    expect(licensedByConfig({ AGENTIKO_API_BASE_URL: 'http://agent', AGENTIKO_AVAILABLE: 'false' })).toBe(false)
  })

  it('is not licensed without an endpoint, or without config', () => {
    expect(licensedByConfig({ AGENTIKO_API_BASE_URL: '' })).toBe(false)
    expect(licensedByConfig(undefined)).toBe(false)
  })

  it('still reads the deprecated AUTOPILOT_ names', () => {
    expect(licensedByConfig({ AUTOPILOT_API_BASE_URL: 'http://agent' })).toBe(true)
  })
})

describe('the icon of a brand saved in Settings', () => {
  const head = (): Document => {
    document.head.innerHTML = '<link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
    return document
  }

  it('a saved symbol is the tab icon; a letter stands in when only a logo is saved; a preset alone changes nothing', () => {
    const symbol = 'data:image/png;base64,iVBORw0KGgo='
    expect(savedIconHref({ brand: { symbolUrl: symbol } } as never)).toBe(symbol)
    expect(savedIconHref({ brand: { logoUrl: 'https://x.example.com/l.svg' }, login: { installationName: 'Acme' } } as never)).toMatch(/^data:image\/svg\+xml,/)
    expect(savedIconHref({ brand: { logoUrl: 'https://x.example.com/l.svg' }, login: {} } as never)).toBeUndefined()
    expect(savedIconHref({ login: { logoUrl: 'https://x.example.com/l.svg' } } as never)).toBeUndefined()
  })

  it('applyIconHref repoints the icon links; an SVG leaves the apple-touch icon alone', () => {
    const doc = head()
    applyIconHref('data:image/svg+xml,%3Csvg%3E', doc)
    expect([...doc.head.querySelectorAll('link[rel="icon"]')].map((link) => link.getAttribute('href'))).toEqual(['data:image/svg+xml,%3Csvg%3E', 'data:image/svg+xml,%3Csvg%3E'])
    expect(doc.head.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('/apple-touch-icon.png')
    applyIconHref('data:image/png;base64,iVBORw0KGgo=', doc)
    expect(doc.head.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('data:image/png;base64,iVBORw0KGgo=')
  })
})
