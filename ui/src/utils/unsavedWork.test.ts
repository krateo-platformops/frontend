// @vitest-environment jsdom
/** What the browser asks before the page is closed or reloaded while something registered holds work, and when it asks nothing. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { __resetSessionEnding, beginSessionEnding } from './sessionEnding'
import { registerUnsavedWork } from './unsavedWork'

const closing = (): boolean => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)

  return event.defaultPrevented
}

describe('registerUnsavedWork', () => {
  let holds = true
  let release = () => undefined as void
  beforeEach(() => {
    holds = true
    release = registerUnsavedWork(() => holds)
  })
  afterEach(() => {
    release()
    __resetSessionEnding()
  })

  it('asks while work is held, and only then', () => {
    expect(closing()).toBe(true)
    holds = false
    expect(closing()).toBe(false)
    holds = true
    release()
    expect(closing()).toBe(false)
  })

  it('asks nothing once the session is ending', () => {
    beginSessionEnding()
    expect(closing()).toBe(false)
  })
})
