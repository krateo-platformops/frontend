import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isPlatformPath } from '../transport/sameOriginPath'

import { outsideReservedSpace } from './reservedSpace'

const route = (path: string) => ({ element: null, path })

describe('isPlatformPath', () => {
  it.each(['/_krateo', '/_krateo/', '/_krateo/snowplow', '/_krateo/snowplow/call', '//_krateo/x', '_krateo/x', '/_KRATEO/Snowplow', '/%5Fkrateo/snowplow', '/_krateo%2Fx', '/_krateo/%'])(
    'refuses %s',
    (path) => { expect(isPlatformPath(path)).toBe(true) },
  )

  it.each(['/', '/dashboard', '/_krateo-docs', '/x/_krateo/y', '/_kratéo', '/krateo', '/%5Fkrateo-docs', undefined, ''])(
    'leaves %s alone',
    (path) => { expect(isPlatformPath(path)).toBe(false) },
  )
})

describe('outsideReservedSpace', () => {
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => { /* silenced */ }) })
  afterEach(() => { vi.restoreAllMocks() })

  it('drops a navigation or Builder route under /_krateo/ and under /public/, says so, and keeps the rest', () => {
    const kept = outsideReservedSpace([route('/dashboard'), route('/_krateo/snowplow/call'), route('/public/x'), route('/compositions')], 'navigation')
    expect(kept.map((entry) => entry.path)).toEqual(['/dashboard', '/compositions'])
    expect(console.warn).toHaveBeenCalledTimes(2)
    expect(vi.mocked(console.warn).mock.calls.map((call) => String(call[0]))).toEqual([
      expect.stringContaining('"/_krateo/snowplow/call"'),
      expect.stringContaining('"/public/x"'),
    ])
  })
})
