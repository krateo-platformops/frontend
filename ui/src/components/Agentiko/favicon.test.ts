// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { beforeEach, describe, expect, it } from 'vitest'

import { applyFavicon, FAVICON_FILES } from './favicon'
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

  it('starts on the Krateo set declared in index.html', () => {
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
