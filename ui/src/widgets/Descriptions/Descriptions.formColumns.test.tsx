// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Descriptions from './Descriptions'

const original = globalThis.ResizeObserver
afterEach(() => {
  cleanup()
  globalThis.ResizeObserver = original
})

const items = [
  { label: 'A', value: 'one' },
  { label: 'B', value: 'two' },
  { label: 'C', section: 'More', value: 'three' },
  { label: 'D', section: 'More', value: 'four' },
]

const renderForm = (column: number | undefined, width: number) => {
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(element: Element) { this.callback([{ contentRect: { width }, target: element } as ResizeObserverEntry], this) }
    unobserve() { /* nothing */ }
    disconnect() { /* nothing */ }
  }
  return render(<Descriptions resourcesRefs={{ items: [] }} uid='f' widget={{} as never} widgetData={{ column, items, variant: 'form' } as never} />)
}

const sectionsOf = (container: HTMLElement) => [...container.querySelectorAll('section')]

describe('Descriptions variant form honours `column`', () => {
  it('keeps the rail layout, with no grid, for one column or none', () => {
    for (const column of [undefined, 1]) {
      const { container, unmount } = renderForm(column, 1240)
      for (const section of sectionsOf(container)) {
        expect(section.className).not.toMatch(/sectionGrid/)
        expect(section.getAttribute('style')).toBeNull()
        for (const field of section.querySelectorAll('[class*="field_"]')) { expect(field.className).not.toMatch(/fieldGrid/) }
      }
      unmount()
    }
  })

  it('makes each section its own grid of the given columns, fields without the rail', () => {
    const { container } = renderForm(2, 1240)
    const sections = sectionsOf(container)
    expect(sections).toHaveLength(2)
    for (const section of sections) {
      expect(section.className).toMatch(/sectionGrid/)
      expect(section.getAttribute('style')).toContain('--description-columns: 2')
    }
    expect(container.querySelectorAll('[class*="fieldGrid"]')).toHaveLength(4)
    expect(sections[1]?.textContent).toContain('More')
  })

  it('falls to one column, and the rail, in a narrow container', () => {
    const { container } = renderForm(2, 390)
    for (const section of sectionsOf(container)) { expect(section.className).not.toMatch(/sectionGrid/) }
    expect(container.querySelectorAll('[class*="fieldGrid"]')).toHaveLength(0)
  })

  it('uses the width of the container, so three columns need room for three', () => {
    expect(sectionsOf(renderForm(3, 720).container)[0]?.getAttribute('style')).toContain('--description-columns: 3')
  })

  it('an item with `span` takes that many columns of the grid, never more than there are', () => {
    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(element: Element) { this.callback([{ contentRect: { width: 1240 }, target: element } as ResizeObserverEntry], this) }
      unobserve() { /* nothing */ }
      disconnect() { /* nothing */ }
    }
    const spanItems = [{ label: 'Version', value: '1.2.0' }, { label: 'Digest', span: 2, value: 'sha256:abc' }, { label: 'Package', span: 5, value: 'oci://example' }]
    const { container } = render(<Descriptions resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={{ column: 2, items: spanItems, variant: 'form' } as never} />)
    const fields = [...container.querySelectorAll<HTMLElement>('[class*="fieldGrid"]')]
    expect(fields.map((field) => field.style.gridColumn)).toEqual(['', 'span 2', 'span 2'])
  })

  it('a span is ignored in one column, where every field already has its own row', () => {
    const { container } = renderForm(1, 1240)
    expect(container.querySelectorAll('[style*="grid-column"]')).toHaveLength(0)
  })
})
