// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { createAllowlistedGet, createAllowlistedPost } from './allowlistedPost'
import { isPathOfThisApp, resolveSameOriginPath } from './sameOriginPath'

const ORIGIN = 'https://portal.example'

describe('no address of the portal may name the platform\'s space (/_krateo/)', () => {
  it.each([
    '/_krateo/snowplow/call?resource=x',
    '/_krateo/snowplow',
    '/x/../_krateo/snowplow/call',
    '/x/%2e%2e/_krateo/snowplow/call',
    '/%5Fkrateo/snowplow/call',
    '/_KRATEO/snowplow/call',
  ])('resolveSameOriginPath refuses %s', (path) => {
    const verdict = resolveSameOriginPath(path, ORIGIN)
    expect(verdict.ok).toBe(false)
  })

  it.each(['/dashboard', '/_krateo-docs', '/public/x?next=/_krateo/snowplow', '/a/_krateo/b'])('resolveSameOriginPath admits %s', (path) => {
    expect(resolveSameOriginPath(path, ORIGIN).ok).toBe(true)
  })

  it('a link, a redirect target or a saved return cannot be one either, however it is spelled', () => {
    for (const path of ['/_krateo/snowplow/call', '/%5Fkrateo/snowplow', '/_Krateo']) { expect(isPathOfThisApp(path)).toBe(false) }
    for (const path of ['/dashboard', '/search?q=/_krateo/x', '/_krateo-docs']) { expect(isPathOfThisApp(path)).toBe(true) }
  })

  it('a public POST or GET is refused there even when the allowlist admits the whole origin', async () => {
    const post = createAllowlistedPost(['/'])
    const get = createAllowlistedGet(['/'])
    await expect(post('/_krateo/snowplow/call', {})).rejects.toThrow(/platform's space/)
    await expect(get('/_krateo/snowplow/call')).rejects.toThrow(/platform's space/)
  })
})
