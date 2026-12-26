// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buttonLabelFont, labelMeasurer, useButtonLabelWidth } from './useButtonLabelWidth'

const fontsUsed: string[] = []
class FakeCanvas {
  getContext() {
    const context = { font: '', measureText: (text: string) => ({ width: text.length * 6 }) }
    return new Proxy(context, {
      set: (target, key, value: string) => {
        if (key === 'font') { fontsUsed.push(value) }
        return Reflect.set(target, key, value)
      },
    })
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  fontsUsed.length = 0
})

describe('labelMeasurer', () => {
  it('has nothing to measure with where there is no OffscreenCanvas (a test, an old browser): the estimate by letters stays', () => {
    expect(labelMeasurer(12)).toBeUndefined()
  })

  it('measures in the button\'s own font and gives a pixel of slack for the browser\'s rounding', () => {
    vi.stubGlobal('OffscreenCanvas', FakeCanvas)
    const measure = labelMeasurer(12)
    expect(fontsUsed).toEqual([buttonLabelFont(12)])
    expect(buttonLabelFont(12)).toMatch(/^600 12px Inter/)
    expect(measure?.('Approva')).toBe(7 * 6 + 1)
  })
})

describe('useButtonLabelWidth', () => {
  it('measures again when a font finishes loading, since before that the canvas measured the fallback face', () => {
    vi.stubGlobal('OffscreenCanvas', FakeCanvas)
    const listeners: (() => void)[] = []
    vi.stubGlobal('document', Object.assign(document, { fonts: { addEventListener: (_: string, listener: () => void) => { listeners.push(listener) }, removeEventListener: vi.fn() } }))
    const { result } = renderHook(() => useButtonLabelWidth(12))
    const first = result.current
    expect(first?.('ab')).toBe(13)
    act(() => {
      listeners.forEach((listener) => { listener() })
    })
    expect(result.current).not.toBe(first)
  })
})
