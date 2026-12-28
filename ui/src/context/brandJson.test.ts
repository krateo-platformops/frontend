// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchSavedBrand, isImageAddress, parseSavedBrand } from './brandJson'
import { fetchConfig } from './ConfigContext'

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const SVG = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='

afterEach(() => { vi.unstubAllGlobals() })

describe('which addresses an <img> may be given', () => {
  it.each([
    ['https://cdn.example.com/logo.svg', true],
    ['/brand/logo.png', true],
    [PNG, true],
    [SVG, true],
    ['http://cdn.example.com/logo.svg', false],
    ['//cdn.example.com/logo.svg', false],
    // eslint-disable-next-line no-script-url -- the address under test
    ['javascript:alert(1)', false],
    ['data:text/html;base64,PGI+', false],
    ['data:image/jpeg;base64,/9j/4AAQ', false],
    ['data:image/svg+xml,<svg onload=alert(1)>', false],
    ['', false],
  ])('%s -> %s', (address, ok) => { expect(isImageAddress(address)).toBe(ok) })
})

describe('reading brand.json by its content', () => {
  it('keeps the three keys it knows, trimmed', () => {
    expect(parseSavedBrand(JSON.stringify({ login: { logoAlt: ' Acme ', logoUrl: SVG, other: 'x', symbolUrl: PNG } }))).toEqual({ logoAlt: 'Acme', logoUrl: SVG, symbolUrl: PNG })
  })

  it('drops a value the browser must not load, and says nothing when none is left', () => {
    expect(parseSavedBrand(JSON.stringify({ login: { logoUrl: 'http://example.com/a.png', symbolUrl: ['java', 'script:1'].join('') } }))).toBeUndefined()
    expect(parseSavedBrand(JSON.stringify({ login: { logoAlt: 'Acme', logoUrl: 'http://example.com/a.png' } }))).toEqual({ logoAlt: 'Acme' })
  })

  it('is not fooled by the app\'s index.html, an empty file, a list or a JSON that is not a brand', () => {
    expect(parseSavedBrand('<!doctype html><html></html>')).toBeUndefined()
    expect(parseSavedBrand('')).toBeUndefined()
    expect(parseSavedBrand('[]')).toBeUndefined()
    expect(parseSavedBrand('{"api":{}}')).toBeUndefined()
    expect(parseSavedBrand('{"login":[]}')).toBeUndefined()
  })
})

const answer = (body: string, ok = true) => ({ json: () => Promise.resolve(JSON.parse(body) as unknown), ok, statusText: ok ? 'OK' : 'Not Found', text: () => Promise.resolve(body) })

describe('config.json and brand.json together', () => {
  const preset = { api: {}, login: { installationName: 'Acme Platform', logoUrl: 'https://preset.example.com/logo.svg' } }
  const serve = (brand: ReturnType<typeof answer> | Error) => vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (url.endsWith('/config/brand.json')) { return brand instanceof Error ? Promise.reject(brand) : Promise.resolve(brand) }
    return Promise.resolve(answer(JSON.stringify(preset)))
  }))

  it('the saved logo wins over the preset, key by key, and the rest of login stays', async () => {
    serve(answer(JSON.stringify({ login: { logoUrl: SVG, symbolUrl: PNG } })))
    const config = await fetchConfig()
    expect(config.login).toEqual({ installationName: 'Acme Platform', logoUrl: SVG, symbolUrl: PNG })
    expect(config.brand).toEqual({ logoUrl: SVG, symbolUrl: PNG })
  })

  it.each([
    ['no file (404)', answer('{}', false)],
    ['the app\'s index.html answered 200', { ...answer('{}'), text: () => Promise.resolve('<!doctype html><html></html>') }],
    ['a network error', new Error('offline')],
  ])('%s: config.json stands exactly as it came', async (_name, brand) => {
    serve(brand)
    expect(await fetchConfig()).toEqual(preset)
  })

  it('fetchSavedBrand never throws', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    expect(await fetchSavedBrand()).toBeUndefined()
  })
})
