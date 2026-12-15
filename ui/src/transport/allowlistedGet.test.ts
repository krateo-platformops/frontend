// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAllowlistedGet, PublicPostRefused } from './allowlistedPost'

afterEach(() => { vi.unstubAllGlobals() })

describe('allowlisted get', () => {
  it('reads a path under the allowlist with no credential', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}')))
    vi.stubGlobal('fetch', fetchMock)
    await createAllowlistedGet(['/request-access/api/v1/'])('/request-access/api/v1/config')
    expect(fetchMock).toHaveBeenCalledWith('/request-access/api/v1/config', { credentials: 'omit', headers: { Accept: 'application/json' }, method: 'GET' })
  })

  it('refuses a path off the allowlist, a traversal out of it, another origin, and an empty allowlist: nothing is sent', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const get = createAllowlistedGet(['/request-access/api/v1/'])
    await expect(get('/call?x=1')).rejects.toBeInstanceOf(PublicPostRefused)
    await expect(get('/request-access/api/v1/../../call')).rejects.toBeInstanceOf(PublicPostRefused)
    await expect(get('//evil.example/request-access/api/v1/config')).rejects.toBeInstanceOf(PublicPostRefused)
    await expect(createAllowlistedGet([])('/request-access/api/v1/config')).rejects.toBeInstanceOf(PublicPostRefused)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
