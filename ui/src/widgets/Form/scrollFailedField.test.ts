// @vitest-environment jsdom
/**
 * A refused submit forces the scroll only when the first invalid field is COVERED (under the sticky
 * action bar); a field plainly in view (a short form, a drawer) is left alone. The layout itself is
 * e2e/publicScroll.spec.ts; here the hit-test is stubbed, as jsdom has no layout.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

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
})
