import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { i18n, setLocale } from '../../i18n'

import { diag, type Diagnostic, renderDiagnostic, renderEnglish } from './diagnostic'

/**
 * THE ENGLISH OF EVERY CODE IS THE SENTENCE IT REPLACED.
 *
 * The agent reads these as tool results, so a code's English must be byte-identical to what the
 * logic layer said before it was structured. Each row below is written the way the old code wrote it
 * (a template literal over the same values), NOT read back from the catalog, so a drift in the
 * catalog fails here rather than being compared with itself.
 */
const at = 'verbsDescription[1] (get)'
const method = 'GET'
const path = '/things/{id}'

const OLD: Array<[string, Diagnostic, string]> = [
  ['validation.verb-path-missing', diag('validation.verb-path-missing', { at, path }), `${at}: path ${path} is not in the OAS document`],
  ['validation.verb-method-missing', diag('validation.verb-method-missing', { at, has: 'GET, PUT', method: 'POST', path }), `${at}: ${path} has no POST operation in the OAS document (it has GET, PUT)`],
  ['validation.in-path-not-param', diag('validation.in-path-not-param', { at, inPath: 'petId', index: 0, verbPath: path }), `${at}.fieldMapping[0]: inPath petId is not a path parameter of ${path}`],
  ['validation.status-not-carried', diag('validation.status-not-carried', { at, field: 'uid' }), `${at}: reads status.uid, which is not a status field — add uid to identifiers or additionalStatusFields, or the request never has it`],
  ['validation.identifiers-unchecked', diag('validation.identifiers-unchecked'), 'identifiers cannot be checked: there is no get or findby verb whose response declares them'],
  ['validation.get-no-response', diag('validation.get-no-response', { method, path }), `the get verb (${method} ${path}) declares no JSON success response, so no identifier can be found in it`],
  ['validation.identifier-missing (get)', diag('validation.identifier-missing', { field: 'metadata.uid', method, path, source: 'get' }), `identifier metadata.uid is not a field of the get response (${method} ${path})`],
  ['validation.identifier-missing (findby)', diag('validation.identifier-missing', { field: 'id', method, path, source: 'findby' }), `identifier id is not a field of the findby item (${method} ${path})`],
  ['validation.status-field-missing (findby)', diag('validation.status-field-missing', { field: 'owner', method, path, source: 'findby' }), `additionalStatusField owner is not a field of the findby item (${method} ${path})`],
  ['validation.findby-envelope with arrays', diag('validation.findby-envelope', { arrays: 'data, included', hasArrays: 'yes', method, path, reason: 'itemsPath .x does not name an array of the findby response' }), `findby (${method} ${path}): itemsPath .x does not name an array of the findby response (its arrays: data, included)`],
  ['validation.findby-envelope without', diag('validation.findby-envelope', { arrays: '', hasArrays: 'no', method, path, reason: 'the findby declares no JSON success response' }), `findby (${method} ${path}): the findby declares no JSON success response`],
  ['notice.no-get named', diag('notice.no-get', { hasKind: 'yes', kind: 'Pet' }), 'Pet has no get verb: oasgen builds its status from the findby response — one item of its envelope — and every observe walks the findby list (oasgen#146).'],
  ['notice.no-get unnamed', diag('notice.no-get', { hasKind: 'no', kind: '' }), 'This Kind has no get verb: oasgen builds its status from the findby response — one item of its envelope — and every observe walks the findby list (oasgen#146).'],
  ['security.skipped', diag('security.skipped', { name: 'oauth2', reason: 'oauth2 is not generated: the controller has no token flow', type: 'oauth2' }), 'security scheme oauth2 (oauth2) is skipped: oauth2 is not generated: the controller has no token flow'],
  ['auth.no-credentials', diag('auth.no-credentials'), 'no security scheme in the spec is supported, so the generated Configuration has no credentials field'],
  ['verbatim', diag('verbatim', { text: 'a sentence {with braces} and an \'apostrophe\'' }), 'a sentence {with braces} and an \'apostrophe\''],
]

describe('diagnostic: English is byte-identical to the sentence each code replaced', () => {
  it.each(OLD)('%s', (_name, entry, old) => {
    expect(renderEnglish(entry)).toBe(old)
  })

  it('renders a nested diagnostic first, in the same language', () => {
    expect(renderEnglish(diag('validation.findby-envelope', { arrays: '', hasArrays: 'no', method, path, reason: diag('verbatim', { text: 'inner' }) })))
      .toBe(`findby (${method} ${path}): inner`)
  })
})

describe('diagnostic: the agent reads English whatever the viewer reads', () => {
  afterEach(async () => { await setLocale('en') })

  it('renderEnglish does not follow the locale, renderDiagnostic does', async () => {
    i18n.addResource('it', 'translation', 'app.controller.diag.auth.no-credentials', 'nessuno schema di sicurezza è supportato')
    await setLocale('it')
    expect(renderEnglish(diag('auth.no-credentials'))).toBe('no security scheme in the spec is supported, so the generated Configuration has no credentials field')
    expect(renderDiagnostic(diag('auth.no-credentials'))).toBe('nessuno schema di sicurezza è supportato')
    i18n.removeResourceBundle('it', 'translation')
  })
})

describe('the inspector decides by code, never by text', () => {
  const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

  it('KindInspector compares no rendered text and no English literal', () => {
    const source = read('KindInspector.tsx')
    expect(source).not.toMatch(/\.startsWith\(/)
    expect(source).not.toMatch(/NO_CREDENTIALS/)
    expect(source).not.toMatch(/warnings\.(?:some|filter)\(\s*\(?line/)
    expect(source).toMatch(/\.code ===/)
  })
})
