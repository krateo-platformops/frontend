/**
 * A Row item's breakpoint fields hold only in their own band of widths (frontend#1539): antd applies one from that width up, so
 * `size: 12, xs: 24` drew the item at full width on every screen.
 */
import { describe, expect, it } from 'vitest'

import { columnSpans } from './columnSpans'

describe('columnSpans', () => {
  it('size: 12, xs: 24 is full width only below sm, half from sm up', () => {
    expect(columnSpans(12, { xs: 24 })).toEqual({ sm: 12, span: 12, xs: 24 })
  })

  it('a band in the middle gives size back above it', () => {
    expect(columnSpans(6, { md: 12 })).toEqual({ lg: 6, md: 12, span: 6 })
  })

  it('two bands next to each other: the second ends the first, size comes back after the second', () => {
    expect(columnSpans(8, { sm: 12, xs: 24 })).toEqual({ md: 8, sm: 12, span: 8, xs: 24 })
  })

  it('xxl has no band above it', () => {
    expect(columnSpans(12, { xxl: 6 })).toEqual({ span: 12, xxl: 6 })
  })

  it('without breakpoint fields it is size alone', () => {
    expect(columnSpans(24, {})).toEqual({ span: 24 })
  })
})
