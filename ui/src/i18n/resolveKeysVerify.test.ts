import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { resetMissingKeyWarnings } from './resolve'

import { i18n, resolveMessageKeys, setLocale } from '.'

const BUNDLE = 'translation'
const KEY = 'verify.crd.field'
const EN = 'How many copies run.'

describe('resolveMessageKeys: `<field>KeyVerify`, the catalog text is for this exact English', () => {
  let warn: MockInstance<typeof console.warn>

  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { [KEY]: EN })
    i18n.addResources('it', BUNDLE, { [KEY]: 'Quante copie sono in esecuzione.' })
    resetMissingKeyWarnings()
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await setLocale('it')
  })

  afterEach(async () => {
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    warn.mockRestore()
    await setLocale('en')
  })

  it('shows the translation while the literal is still the English the catalog was written for', () => {
    const out = resolveMessageKeys({ description: EN, descriptionKey: KEY, descriptionKeyVerify: true })
    expect(out).toEqual({ description: 'Quante copie sono in esecuzione.' })
  })

  it('ignores a difference in white space only (a CRD wraps its lines)', () => {
    expect(resolveMessageKeys({ description: 'How many  copies\nrun.', descriptionKey: KEY, descriptionKeyVerify: true })).toEqual({ description: 'Quante copie sono in esecuzione.' })
  })

  it('treats the typographic apostrophe of the catalog and the straight one of the cluster as the same text', () => {
    i18n.addResources('en', BUNDLE, { [`${KEY}.apos`]: 'The installation\u2019s name.' })
    i18n.addResources('it', BUNDLE, { [`${KEY}.apos`]: 'Il nome dell\u2019installazione.' })
    expect(resolveMessageKeys({ description: "The installation's name.", descriptionKey: `${KEY}.apos`, descriptionKeyVerify: true })).toEqual({ description: 'Il nome dell\u2019installazione.' })
  })

  it('shows the live English when the text on the cluster has moved on, in Italian and in English', async () => {
    const moved = { description: 'How many copies run at most.', descriptionKey: KEY, descriptionKeyVerify: true }
    expect(resolveMessageKeys(moved)).toEqual({ description: 'How many copies run at most.' })
    await setLocale('en')
    expect(resolveMessageKeys(moved)).toEqual({ description: 'How many copies run at most.' })
  })

  it('shows the literal for a key the catalog does not have, with no warning, whether or not the verify is set', () => {
    expect(resolveMessageKeys({ description: 'New text', descriptionKey: 'verify.crd.none', descriptionKeyVerify: true })).toEqual({ description: 'New text' })
    expect(resolveMessageKeys({ description: 'New text', descriptionKey: 'verify.crd.none' })).toEqual({ description: 'New text' })
    expect(warn).not.toHaveBeenCalled()
  })

  it('compares nothing without the verify: a key whose English differs from its literal still wins', () => {
    expect(resolveMessageKeys({ description: 'Another sentence', descriptionKey: KEY })).toEqual({ description: 'Quante copie sono in esecuzione.' })
  })

  it('removes the verify with the key, at any depth, and leaves one that has no key beside it', () => {
    const out = resolveMessageKeys({ properties: { replicas: { description: EN, descriptionKey: KEY, descriptionKeyVerify: true, type: 'integer' } } })
    expect(JSON.stringify(out)).not.toContain('Verify')
    expect(JSON.stringify(out)).not.toContain('descriptionKey')
    expect(resolveMessageKeys({ description: 'x', descriptionKeyVerify: true })).toEqual({ description: 'x', descriptionKeyVerify: true })
  })
})
