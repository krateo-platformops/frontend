// @vitest-environment jsdom
/**
 * A refused submit forces the scroll only when the first invalid field is COVERED (under the sticky
 * action bar); a field plainly in view (a short form, a drawer) is left alone. The layout itself is
 * e2e/publicScroll.spec.ts; here the hit-test is stubbed, as jsdom has no layout.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import styles from './Form.module.css'
import { scrollFailedField } from './scrollFailedField'

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

const setup = (hitIsInsideItem: boolean, rect: { bottom: number; top: number } = { bottom: 500, top: 460 }) => {
  document.body.innerHTML = '<div class="ant-form-item" id="item"><input id="email"></div><div id="bar"></div>'
  const item = document.getElementById('item') as HTMLElement
  vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({ ...rect, height: rect.bottom - rect.top, left: 0, right: 300, toJSON: () => ({}), width: 300, x: 0, y: rect.top })
  document.elementFromPoint = () => (hitIsInsideItem ? document.getElementById('email') : document.getElementById('bar'))
  const scrollToField = vi.fn()
  scrollFailedField({ scrollToField }, ['email'])
  return scrollToField
}

describe('scrollFailedField', () => {
  it('forces the scroll when something else is on top of the field', () => {
    expect(setup(false)).toHaveBeenCalledWith(['email'], { block: 'center', scrollMode: 'always' })
  })

  it('leaves a visible field to the if-needed mode, so a short form or a drawer does not jump', () => {
    expect(setup(true)).toHaveBeenCalledWith(['email'], { block: 'center', scrollMode: 'if-needed' })
  })

  it('forces the scroll when the field starts on screen but its end is below the fold', () => {
    // The input is on screen (antd's own test would stop here); the item, with its message, is not.
    expect(setup(true, { bottom: window.innerHeight + 90, top: window.innerHeight - 70 })).toHaveBeenCalledWith(['email'], { block: 'center', scrollMode: 'always' })
  })

  it('forces the scroll for a field it cannot find on the page', () => {
    const scrollToField = vi.fn()
    scrollFailedField({ scrollToField }, ['nope'])
    expect(scrollToField).toHaveBeenCalledWith(['nope'], { block: 'center', scrollMode: 'always' })
  })

  describe('while the message opens', () => {
    const watchers: Array<{ callback: () => void; disconnect: ReturnType<typeof vi.fn> }> = []
    beforeEach(() => {
      watchers.length = 0
      vi.stubGlobal('ResizeObserver', class {
        disconnect = vi.fn()
        constructor(callback: () => void) { watchers.push({ callback, disconnect: this.disconnect }) }
        observe = vi.fn()
      })
    })
    afterEach(() => { vi.unstubAllGlobals() })

    it('checks again each time the item grows, so a message that opens after the first scroll does not leave the field short', () => {
      const scrollToField = setup(false)
      expect(scrollToField).toHaveBeenCalledTimes(1)
      watchers[0]?.callback()
      watchers[0]?.callback()
      expect(scrollToField).toHaveBeenCalledTimes(3)
    })

    it('watches the action bar too: its summary drawn after the message, or before it, covers the field either way', () => {
      document.body.innerHTML = `<div id="form"><div class="ant-form-item" id="item"><input id="email"></div><div id="bar" class="${styles.extra}"></div></div>`
      const item = document.getElementById('item') as HTMLElement
      vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({ bottom: 500, height: 40, left: 0, right: 300, toJSON: () => ({}), top: 460, width: 300, x: 0, y: 460 })
      let covered = false
      document.elementFromPoint = () => document.getElementById(covered ? 'bar' : 'email')
      const observed: Element[] = []
      vi.stubGlobal('ResizeObserver', class {
        constructor(callback: () => void) { watchers.push({ callback, disconnect: this.disconnect }) }
        disconnect = vi.fn()
        observe = (target: Element) => { observed.push(target) }
      })
      const scrollToField = vi.fn()
      scrollFailedField({ scrollToField }, ['email'])
      expect(observed).toEqual([item, document.getElementById('bar')])
      expect(scrollToField).toHaveBeenLastCalledWith(['email'], { block: 'center', scrollMode: 'if-needed' })
      // The message came first and the field was still seen; 300 ms later the summary is drawn and covers it: moved at once.
      covered = true
      watchers[0]?.callback()
      expect(scrollToField).toHaveBeenLastCalledWith(['email'], { block: 'center', scrollMode: 'always' })
      // And the field stays put when, after that, nothing covers it.
      covered = false
      watchers[0]?.callback()
      expect(scrollToField).toHaveBeenLastCalledWith(['email'], { block: 'center', scrollMode: 'if-needed' })
    })

    it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])('never scrolls again once the person has used their %s', (move) => {
      const scrollToField = setup(false)
      window.dispatchEvent(new Event(move))
      expect(watchers[0]?.disconnect).toHaveBeenCalledTimes(1)
      // Even a late size change the observer had already queued does not move the page.
      const before = scrollToField.mock.calls.length
      window.dispatchEvent(new Event('wheel'))
      expect(scrollToField).toHaveBeenCalledTimes(before)
      expect(watchers[0]?.disconnect).toHaveBeenCalledTimes(1)
    })

    it('has one watch at a time: the next refused submit takes the old one down', () => {
      setup(false)
      setup(false)
      expect(watchers).toHaveLength(2)
      expect(watchers[0]?.disconnect).toHaveBeenCalledTimes(1)
      expect(watchers[1]?.disconnect).not.toHaveBeenCalled()
    })

    it('ends when the item has left the page, and does not scroll for it', () => {
      const scrollToField = setup(false)
      document.getElementById('item')?.remove()
      watchers[0]?.callback()
      expect(scrollToField).toHaveBeenCalledTimes(1)
      expect(watchers[0]?.disconnect).toHaveBeenCalledTimes(1)
    })
  })
})
