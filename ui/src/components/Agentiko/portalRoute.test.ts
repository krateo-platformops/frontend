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
    expect(['/agentiko/sessions/1', '/autopilot/x', '/assets/app.js', '/api/v1/x', '/apis/g/v/r', '/call?resource=x', '/call'].map((p) => portalRoute(`${ORIGIN}${p}`, ORIGIN))).toEqual(Array(7).fill(null))
  })
  it('CONTROL: a page whose name only STARTS like one of those is still a page', () => {
    expect(['/callers', '/apiary', '/assets-report', '/agentiko-notes'].map((p) => portalRoute(`${ORIGIN}${p}`, ORIGIN))).toEqual(['/callers', '/apiary', '/assets-report', '/agentiko-notes'])
  })
})
