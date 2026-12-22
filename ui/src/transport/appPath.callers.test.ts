// @vitest-environment jsdom
/**
 * ONE RULE for "a path of this app", asked of every caller that decides it (isPathOfThisApp in transport/sameOriginPath):
 * a link from data (isAppPath), an action's or a row's destination (isInAppRoute), the sign-in return (resolveNextPath),
 * the saved step-up return (safeReturnPath), a cause's link (causeLinkPath), an image address (isOwnImage) and a form
 * result's href (safeHref). The URL parser REMOVES tabs, carriage returns and line feeds, so `/<tab>/host/x` would become
 * `//host/x`: every caller must refuse it, and each keeps accepting what was valid.
 */
import { describe, expect, it } from 'vitest'

import { isAppPath } from '../components/AppLink/AppLink'
import { isOwnImage } from '../components/SafeMarkdown/SafeMarkdown'
import { causeLinkPath } from '../hooks/servicePath'
import { safeReturnPath } from '../stepup/stepUpPending'
import { isInAppRoute } from '../utils/navigation'
import { resolveNextPath } from '../utils/nextPath'
import { safeHref } from '../widgets/Form/checkboxField'

import { hasControlCharacter, isPathOfThisApp } from './sameOriginPath'

const TAB = '\t'
const LF = '\n'
const CR = '\r'
const NUL = '\u0000'
const DEL = '\u007f'

/** Refused by every caller: leaves the app, or is no path at all. */
const REFUSED: Array<[string, string]> = [
  ['protocol-relative', '//h'],
  ['protocol-relative with a path', '//h/x'],
  ['a backslash after the slash', '/\\h'],
  ['a backslash inside the path', '/a\\h'],
  ['a tab after the slash', `/${TAB}/h/x`],
  ['a line feed after the slash', `/${LF}/h/x`],
  ['a carriage return after the slash', `/${CR}/h/x`],
  ['a tab inside the path', `/a${TAB}b`],
  ['a NUL', `/a${NUL}b`],
  ['DEL', `/a${DEL}b`],
  ['a tab in the query', `/a?q=${TAB}x`],
  ['an absolute address', 'https://h'],
  ['a script scheme', `${'java'}script:alert(1)`],
  ['data:', 'data:text/html,x'],
  ['no leading slash', 'a/b'],
  ['empty', ''],
]
/** Valid today and still valid: the control. */
const ACCEPTED: Array<[string, string]> = [
  ['the root', '/'],
  ['a page', '/compositions'],
  ['a nested page', '/compositions/demo/vm-1'],
  ['a query', '/compositions?tab=events&x=1'],
  ['a hash', '/compositions#top'],
  ['a space in the query', '/x?q=a b'],
  ['an umlaut in the path', '/über/größe'],
  ['an umlaut in the query', '/x?name=Müller'],
  ['a backslash inside a query value', '/x?q=a\\b'],
  ['a backslash inside a hash', '/x#a\\b'],
  ['an encoded slash', '/a%2Fb'],
]

describe('isPathOfThisApp', () => {
  it.each(REFUSED)('refuses %s', (_name, path) => { expect(isPathOfThisApp(path)).toBe(false) })
  it.each(ACCEPTED)('accepts %s', (_name, path) => { expect(isPathOfThisApp(path)).toBe(true) })
  it('refuses what is not a string', () => { expect([undefined, null, 1, {}].map(isPathOfThisApp)).toEqual([false, false, false, false]) })
  it('finds a control character anywhere, and none in ordinary text', () => {
    expect([`a${TAB}`, `${LF}a`, `a${CR}b`, `a${NUL}`, `a${DEL}`].map(hasControlCharacter)).toEqual([true, true, true, true, true])
    expect(['a b', 'über', '/x?q=a\\b', ''].map(hasControlCharacter)).toEqual([false, false, false, false])
  })
})

/** [caller, decides] for the callers whose answer is a yes or a no. */
const YES_NO: Array<[string, (path: string) => boolean]> = [
  ['isAppPath (a link from data)', (path) => isAppPath(path)],
  ['isInAppRoute (an action or row destination)', (path) => isInAppRoute(path)],
  ['isOwnImage (an image address)', (path) => isOwnImage(path)],
]
/** The callers that answer with the path itself, or their fallback. */
const FALLBACK: Array<[string, (path: string) => string, string]> = [
  ['resolveNextPath (the sign-in return)', (path) => resolveNextPath(encodeURIComponent(path)), '/'],
  ['safeReturnPath (the saved step-up return)', (path) => safeReturnPath(path), '/'],
]

describe.each(YES_NO)('%s', (_caller, decides) => {
  it.each(REFUSED)('refuses %s', (_name, path) => { expect(decides(path)).toBe(false) })
  it.each(ACCEPTED)('accepts %s', (_name, path) => { expect(decides(path)).toBe(true) })
})

describe.each(FALLBACK)('%s', (_caller, resolve, home) => {
  it.each(REFUSED)('refuses %s: the fallback', (_name, path) => { expect(resolve(path)).toBe(home) })
  it.each(ACCEPTED)('keeps %s as written', (_name, path) => { expect(resolve(path)).toBe(path) })
})

describe('the other callers that ask the same question', () => {
  const link = (path: string) => causeLinkPath({ field: 'x', reason: 'r' } as never, [{ path, reason: 'r' }])
  it.each(REFUSED)('a cause link refuses %s', (_name, path) => { expect(link(path)).toBeNull() })
  it.each(ACCEPTED)('a cause link keeps %s', (_name, path) => { expect(link(path)).toBe(path) })

  it('a form result\'s href (safeHref) refuses a tab, a line break and a carriage return, which it resolves before the router sees them', () => {
    for (const path of [`/${TAB}/h/x`, `/${LF}/h/x`, `/${CR}/h/x`, '//h/x', '/\\h/x']) { expect(safeHref(path)).toBeUndefined() }
    expect(safeHref('/compositions?tab=events')).toBe('/compositions?tab=events')
  })

  it('isOwnImage keeps a data: picture and refuses another address', () => {
    expect(isOwnImage('data:image/png;base64,AAAA')).toBe(true)
    expect(isOwnImage('https://other.example/p.png')).toBe(false)
    expect(isOwnImage(undefined)).toBe(false)
  })
})
