// @vitest-environment jsdom
/** What a hard load's `krateo.page.ready` says about the program (loadTimings.ts): known values only, never 0 for an unknown. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  ATTR_APP_START_MS,
  ATTR_PROGRAM_BYTES,
  ATTR_PROGRAM_CACHED,
  ATTR_ROUTES_READY_MS,
  ATTR_SIGNED_IN_MS,
  hardLoadAttributes,
  noteRoutesReady,
  noteSignedIn,
  resetLoadTimingsForTests,
} from './loadTimings'

let entries: Array<Partial<PerformanceResourceTiming> & { name: string }> = []
const original = Object.getOwnPropertyDescriptor(performance, 'getEntriesByType')

const asset = (file: string, transferSize: number, decodedBodySize = 5000, origin = window.location.origin) => ({
  decodedBodySize,
  name: `${origin}/assets/${file}`,
  responseEnd: 10,
  transferSize,
})

beforeEach(() => {
  entries = []
  resetLoadTimingsForTests()
  Object.defineProperty(performance, 'getEntriesByType', { configurable: true, value: (type: string) => (type === 'resource' ? entries : []) })
})

afterEach(() => {
  if (original) {
    Object.defineProperty(performance, 'getEntriesByType', original)
  } else {
    Reflect.deleteProperty(performance, 'getEntriesByType')
  }
})

describe('hardLoadAttributes', () => {
  it('knows the first line of our code, and leaves out everything it was not told or could not see', () => {
    const attributes = hardLoadAttributes()
    expect(Number.isInteger(attributes[ATTR_APP_START_MS])).toBe(true)
    expect(attributes[ATTR_APP_START_MS]).toBeGreaterThanOrEqual(0)
    expect(ATTR_ROUTES_READY_MS in attributes).toBe(false)
    expect(ATTR_SIGNED_IN_MS in attributes).toBe(false)
    expect(ATTR_PROGRAM_BYTES in attributes).toBe(false)
    expect(ATTR_PROGRAM_CACHED in attributes).toBe(false)
  })

  it('the routes and the sign-in are whole milliseconds, and the first note counts', () => {
    noteRoutesReady()
    noteSignedIn()
    const first = hardLoadAttributes()
    expect(Number.isInteger(first[ATTR_ROUTES_READY_MS])).toBe(true)
    expect(Number.isInteger(first[ATTR_SIGNED_IN_MS])).toBe(true)
    noteRoutesReady()
    noteSignedIn()
    const second = hardLoadAttributes()
    expect(second[ATTR_ROUTES_READY_MS]).toBe(first[ATTR_ROUTES_READY_MS])
    expect(second[ATTR_SIGNED_IN_MS]).toBe(first[ATTR_SIGNED_IN_MS])
  })

  it('sums transferSize of the same-origin /assets/ files; a file over the network makes it not cached', () => {
    entries = [asset('index-a.js', 3000), asset('react-dom-b.js', 1000), asset('font.woff2', 0), asset('index.js', 99, 5000, 'https://elsewhere.example'), { name: `${window.location.origin}/call?x=1`, transferSize: 777 }]
    const attributes = hardLoadAttributes()
    expect(attributes[ATTR_PROGRAM_BYTES]).toBe(4000)
    expect(attributes[ATTR_PROGRAM_CACHED]).toBe(false)
  })

  it('every file from the cache (transferSize 0 with a body) is cached, 0 bytes', () => {
    entries = [asset('index-a.js', 0), asset('index-b.css', 0)]
    const attributes = hardLoadAttributes()
    expect(attributes[ATTR_PROGRAM_BYTES]).toBe(0)
    expect(attributes[ATTR_PROGRAM_CACHED]).toBe(true)
  })

  it('files with no body size known say nothing about the cache: bytes are given, cached is left out', () => {
    entries = [asset('index-a.js', 0, 0)]
    const attributes = hardLoadAttributes()
    expect(attributes[ATTR_PROGRAM_BYTES]).toBe(0)
    expect(ATTR_PROGRAM_CACHED in attributes).toBe(false)
  })
})
