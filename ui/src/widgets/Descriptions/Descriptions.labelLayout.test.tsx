// @vitest-environment jsdom
/** `labelLayout: inline` on the form variant: label and value on one row, labels an aligned column. Unset, the label is above. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Descriptions, { inlineFits } from './Descriptions'

const original = globalThis.ResizeObserver
afterEach(() => {
  cleanup()
  globalThis.ResizeObserver = original
})

const items = [{ label: 'Name', value: 'storefront' }, { label: 'Namespace', value: 'shop' }]
// jsdom has no text layout: the label width a Range reports is stubbed (the widest label's natural width).
const draw = (extra: Record<string, unknown>, width = 900, label = 0) => {
  Range.prototype.getBoundingClientRect = () => ({ width: label } as DOMRect)
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(element: Element) { this.callback([{ contentRect: { width }, target: element } as ResizeObserverEntry], this) }
    unobserve() { /* nothing */ }
    disconnect() { /* nothing */ }
  }
  return render(<Descriptions resourcesRefs={{ items: [] }} uid='f' widget={{} as never} widgetData={{ items, variant: 'form', ...extra } as never} />).container
}
const section = (container: HTMLElement) => container.querySelector('section')!

describe('Descriptions form labelLayout', () => {
  it('inline: the section is the label/value grid', () => {
    expect(section(draw({ labelLayout: 'inline' })).className).toMatch(/sectionInline/)
  })

  it('unset and above: the label stays above, as before', () => {
    for (const extra of [{}, { labelLayout: 'above' }]) {
      expect(section(draw(extra)).className).not.toMatch(/sectionInline/)
      cleanup()
    }
  })

  it('a 376px column (the composition page right column) is inline for short labels: it fit nothing before', () => {
    expect(section(draw({ labelLayout: 'inline' }, 376, 90)).className).toMatch(/sectionInline/)
  })

  it('falls back only where label column + gap + 160px do not fit; the label share is capped at 40%', () => {
    expect(inlineFits(376, 90)).toBe(true)
    // capped at 120: 120 + 16 + 160 = 296
    expect(inlineFits(300, 400)).toBe(true)
    expect(inlineFits(290, 400)).toBe(false)
    // 90 + 16 + 160 = 266
    expect(inlineFits(200, 90)).toBe(false)
  })

  it('a narrow container, or more than one column, keeps the label above', () => {
    expect(section(draw({ labelLayout: 'inline' }, 200, 90)).className).not.toMatch(/sectionInline/)
    cleanup()
    expect(section(draw({ column: 2, labelLayout: 'inline' })).className).not.toMatch(/sectionInline/)
  })
})
