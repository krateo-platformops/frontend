// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { registerLeaveEntry } from './leaveGuard'
import { installStaleChunkReload, reloadOnceOnStaleChunk } from './staleChunkReload'

const chunkError = (url = 'https://portal.example/assets/BarChart-JO6Ocl_E.js'): TypeError =>
  new TypeError(`Failed to fetch dynamically imported module: ${url}`)

describe('reloadOnceOnStaleChunk', () => {
  let reload: ReturnType<typeof vi.fn>
  beforeEach(() => {
    window.sessionStorage.clear()
    reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(console, 'info').mockImplementation(() => { /* silenced */ })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reloads once for a failed dynamic import', () => {
    expect(reloadOnceOnStaleChunk(chunkError())).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('never reloads while a form holds unsaved changes, and reloads once they are gone', () => {
    const forget = registerLeaveEntry({ changed: () => 3, name: () => 'x', scope: 'page', verb: () => 'create' } as never)
    expect(reloadOnceOnStaleChunk(chunkError())).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    forget()
    expect(reloadOnceOnStaleChunk(chunkError())).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('never reloads on the return of a sign-in: the address carries a code that is good for one request', () => {
    for (const pathname of ['/auth', '/auth/']) {
      vi.stubGlobal('location', { ...window.location, pathname, reload })
      expect(reloadOnceOnStaleChunk(chunkError())).toBe(false)
    }
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload a second time in the same session for the same chunk', () => {
    reloadOnceOnStaleChunk(chunkError())
    expect(reloadOnceOnStaleChunk(chunkError())).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('a later roll (different chunk) can reload again', () => {
    reloadOnceOnStaleChunk(chunkError())
    reloadOnceOnStaleChunk(chunkError('https://portal.example/assets/BarChart-D37pPQuL.js'))
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('reloads once when the style sheet of a lazily imported chunk is gone, as the bundler reports it', () => {
    const styleError = () => new Error('Unable to preload CSS for https://portal.example/assets/planMove-BLSNHUwY.css')
    expect(reloadOnceOnStaleChunk(styleError())).toBe(true)
    expect(reloadOnceOnStaleChunk(styleError())).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('never reloads for a non-chunk widget error', () => {
    expect(reloadOnceOnStaleChunk(new TypeError('x is not a function'))).toBe(false)
    expect(reloadOnceOnStaleChunk(new Error('Failed to fetch dynamically imported module: u'))).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    expect(reloadOnceOnStaleChunk(chunkError())).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads from the vite:preloadError event and suppresses the throw', () => {
    installStaleChunkReload()
    const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: chunkError() })
    window.dispatchEvent(event)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })
})
