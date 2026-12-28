/* eslint-disable no-script-url -- the scripting addresses ARE the hostile inputs under test */
import { describe, expect, it } from 'vitest'

import { portalRoute } from './portalRoute'

const ORIGIN = 'https://portal.example.test'

describe('portalRoute: which links are the portal\'s own pages', () => {
  it('a page on the portal\'s origin is a route, with its query and hash', () => {
    expect(portalRoute(`${ORIGIN}/compositions/alex/web?apiVersion=a%2Fb&kind=K#top`, ORIGIN)).toBe('/compositions/alex/web?apiVersion=a%2Fb&kind=K#top')
    expect(portalRoute('/blueprints', ORIGIN)).toBe('/blueprints')
    expect(portalRoute(ORIGIN, ORIGIN)).toBe('/')
  })
  it('another site, another port, another scheme or something that is not a web address is not', () => {
    expect([
      portalRoute('https://other.example.test/compositions', ORIGIN),
      portalRoute('https://portal.example.test:8443/compositions', ORIGIN),
      portalRoute('http://portal.example.test/compositions', ORIGIN),
      portalRoute('mailto:a@portal.example.test', ORIGIN),
      portalRoute('javascript:alert(1)', ORIGIN),
      portalRoute('//evil.example.test/x', ORIGIN),
    ]).toEqual([null, null, null, null, null, null])
  })
  it('an address the origin answers with something that is not a page stays a new tab', () => {
    expect(['/agentiko/sessions/1', '/autopilot/x', '/assets/app.js', '/api/v1/x', '/apis/g/v/r', '/call?resource=x', '/call'].map((path) => portalRoute(`${ORIGIN}${path}`, ORIGIN))).toEqual(Array(7).fill(null))
  })
  it('CONTROL: a page whose name only STARTS like one of those is still a page', () => {
    expect(['/callers', '/apiary', '/assets-report', '/agentiko-notes'].map((path) => portalRoute(`${ORIGIN}${path}`, ORIGIN))).toEqual(['/callers', '/apiary', '/assets-report', '/agentiko-notes'])
  })
})

describe('portalRoute: a link in an answer is text from a model', () => {
  const hostile = [
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'jav\tascript:alert(1)', ' javascript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'file:///etc/passwd',
    '//evil.example.test/x', '///evil.example.test/x', '/\\evil.example.test/x', '\\\\evil.example.test/x', '\\/evil.example.test/x', '/\t/evil.example.test/x',
    'https:\\\\evil.example.test', 'http://portal.example.test@evil.example.test/x', 'https://portal.example.test.evil.example.test/x',
    'https://portal.example.test:443@evil.example.test/', 'https://evil.example.test/?u=https://portal.example.test',
  ]
  it.each(hostile)('%j never becomes a route in the app', (url) => {
    expect(portalRoute(url, ORIGIN)).toBeNull()
  })
  it('an encoded address stays a path of the portal itself, never another host', () => {
    const encoded = ['/%2F%2Fevil.example.test/x', '/%5Cevil.example.test/x', '/%2fevil.example.test', '/..%2F..%2Fevil', 'https:evil.example.test/x']
    for (const url of encoded) {
      const route = portalRoute(url, ORIGIN)
      expect(route, url).not.toBeNull()
      expect(route!.startsWith('/') && !route!.startsWith('//') && !route!.startsWith('/\\'), `${url} -> ${route}`).toBe(true)
    }
  })
  it('CONTROL: the same function does accept the plain page, so the refusals above are the rules and not a function that refuses all', () => {
    expect(portalRoute('/compositions', ORIGIN)).toBe('/compositions')
  })
})
