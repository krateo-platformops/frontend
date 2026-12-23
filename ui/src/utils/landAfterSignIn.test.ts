// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { landAfterSignIn, safeLoadTarget, setLoaderForTests } from './landAfterSignIn'

const ORIGIN = 'https://portal.example'

describe('safeLoadTarget', () => {
  it.each([
    ['/compositions/ns/x?tab=a#top', '/compositions/ns/x?tab=a#top'],
    ['/', '/'],
    ['/dashboard?range=7d', '/dashboard?range=7d'],
  ])('an address of this portal is kept: %s', (target, expected) => {
    expect(safeLoadTarget(target, ORIGIN)).toBe(expected)
  })

  it.each([
    '//evil.example/x',
    '/\\evil.example/x',
    `${'java'}script:alert(1)`,
    'https://evil.example/x',
    '/\t/evil.example/x',
    'dashboard',
    '',
  ])('anything that could leave the portal goes home: %j', (target) => {
    expect(safeLoadTarget(target, ORIGIN)).toBe('/')
  })
})

describe('landAfterSignIn', () => {
  const load = vi.fn<(to: string) => void>()
  const navigate = vi.fn<(to: string) => void>()
  beforeEach(() => { setLoaderForTests(load) })
  afterEach(() => {
    load.mockReset()
    navigate.mockReset()
  })

  it('the same person: the router moves to the target and nothing is loaded', () => {
    landAfterSignIn('/compositions/x', false, navigate)
    expect(navigate).toHaveBeenCalledWith('/compositions/x')
    expect(load).not.toHaveBeenCalled()
  })

  it('another person: the target is LOADED, and the router is not asked', () => {
    landAfterSignIn('/compositions/x?tab=a', true, navigate)
    expect(load).toHaveBeenCalledWith('/compositions/x?tab=a')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('another person with a target that leaves the portal: home is loaded', () => {
    landAfterSignIn('//evil.example/x', true, navigate)
    expect(load).toHaveBeenCalledWith('/')
  })
})
