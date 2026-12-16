// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildSupportDetails } from './supportDetails'

vi.stubGlobal('__APP_BUILD__', 'abc1234')

afterEach(() => localStorage.clear())

describe('buildSupportDetails', () => {
  const now = new Date('2026-12-14T14:32:09.123Z')

  it('carries the address, the identity, the time and the build, in that order', () => {
    localStorage.setItem('K_user', JSON.stringify({ groups: ['devs', 'krateo:principal:human', 'acme-eng'], user: { username: 'alex' } }))
    expect(buildSupportDetails({ now, path: '/audit' })).toBe('/audit · alex · groups: devs, acme-eng · 2026-12-14 14:32 UTC · portal build abc1234')
  })

  it('leaves out what it does not know instead of printing an empty part', () => {
    expect(buildSupportDetails({ now, path: '/audit' })).toBe('/audit · 2026-12-14 14:32 UTC · portal build abc1234')
  })

  it('puts the caller\'s own parts after the address', () => {
    expect(buildSupportDetails({ extra: ['menus', 'HTTP 502'], now, path: '/' })).toBe('/ · menus · HTTP 502 · 2026-12-14 14:32 UTC · portal build abc1234')
  })
})
