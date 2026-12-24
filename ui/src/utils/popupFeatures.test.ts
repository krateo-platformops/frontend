import { describe, expect, it } from 'vitest'

import { popupFeatures, popupHeight } from './popupFeatures'

describe('the height of the small sign-in window', () => {
  it('a tall screen: as tall as a provider page can need, no more', () => {
    expect(popupHeight(1440)).toBe(940)
    expect(popupHeight(1080)).toBe(940)
    expect(popupFeatures(1080)).toBe('popup=yes,width=520,height=940')
  })
  it('a low screen: what the screen offers less a margin, so the window fits it', () => {
    expect(popupHeight(900)).toBe(820)
    expect(popupHeight(720)).toBe(640)
    expect(popupFeatures(720)).toBe('popup=yes,width=520,height=640')
  })
  it('a very low or unreadable screen: a floor, or the old height when the screen says nothing', () => {
    expect(popupHeight(400)).toBe(480)
    expect(popupHeight(undefined)).toBe(680)
    expect(popupHeight(Number.NaN)).toBe(680)
  })
})
