/**
 * A caption link's `label` is translatable: `labelKey` (and `labelParams`) are declared on the schema, so the CRD keeps them, and the
 * sibling-key rule replaces the label with the catalog text and drops the key before the widget reads it.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n, resolveMessageKeys } from '../../i18n'

const listy = JSON.parse(readFileSync(join(__dirname, 'Listy.schema.json'), 'utf8')) as Record<string, unknown>

/** The properties of a link entry, found by walking to the one object that declares `token` and `href`. */
const linkProperties = (node: unknown): Record<string, unknown> | undefined => {
  if (!node || typeof node !== 'object') { return undefined }
  const object = node as Record<string, unknown>
  const properties = object.properties as Record<string, unknown> | undefined
  if (properties && 'token' in properties && 'href' in properties) { return properties }
  for (const value of Object.values(object)) {
    const found = linkProperties(value)
    if (found) { return found }
  }
  return undefined
}

describe('Listy subPrimaryTextLinks label key', () => {
  beforeEach(() => { i18n.addResources('en', 'translation', { 'a.alerts': 'alerts' }) })
  afterEach(() => { i18n.removeResourceBundle('en', 'translation') })

  it('the schema declares labelKey and labelParams beside label', () => {
    const properties = linkProperties(listy)!
    expect(Object.keys(properties)).toEqual(expect.arrayContaining(['label', 'labelKey', 'labelParams']))
  })

  it('the viewer\'s text replaces the label and the key is not passed on', () => {
    const out = resolveMessageKeys({ subPrimaryTextLinks: [{ href: '/a', label: '{n} alerts', labelKey: 'a.alerts', token: 'alerts' }] })
    expect(out).toEqual({ subPrimaryTextLinks: [{ href: '/a', label: 'alerts', token: 'alerts' }] })
  })
})
