// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions, { columnsFor } from './Descriptions'

describe('columnsFor: `column` is the most columns, the container decides', () => {
  it.each([
    [4, 1100, 4],
    [4, 960, 4],
    [4, 720, 3],
    [4, 520, 2],
    [4, 390, 1],
    [4, 100, 1],
    [2, 390, 1],
    [2, 480, 2],
    [2, 5000, 2],
  ])('column %i in %ipx gives %i', (column, width, expected) => {
    expect(columnsFor(column, width)).toBe(expected)
  })

  it('keeps `column` until the container is measured, and leaves an unset or single column alone', () => {
    expect(columnsFor(4, 0)).toBe(4)
    expect(columnsFor(undefined, 300)).toBeUndefined()
    expect(columnsFor(1, 300)).toBe(1)
  })
})

describe('Descriptions in a narrow container', () => {
  beforeAll(() => {
    const noop = () => undefined
    Object.defineProperty(window, 'matchMedia', {
      value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
      writable: true,
    })
  })
  const original = globalThis.ResizeObserver
  afterEach(() => {
    cleanup()
    globalThis.ResizeObserver = original
  })

  const widgetData = {
    column: 4,
    items: [
      { label: 'A', value: 'one' },
      { label: 'B', value: 'two' },
      { label: 'C', value: 'three' },
      { label: 'D', value: 'four' },
    ],
  }

  const renderAt = (width: number) => {
    globalThis.ResizeObserver = class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(element: Element) { this.callback([{ contentRect: { width }, target: element } as ResizeObserverEntry], this) }
      unobserve() { /* nothing */ }
      disconnect() { /* nothing */ }
    }
    return render(<Descriptions resourcesRefs={{ items: [] }} uid='d' widget={{} as never} widgetData={widgetData as never} />)
  }

  it('lays four items on one row in a wide container, as it always did', () => {
    const { container } = renderAt(1100)
    expect(screen.getByText('four')).toBeTruthy()
    expect(container.querySelectorAll('tr')).toHaveLength(1)
  })

  it('lays them one per row in a 390px container', () => {
    const { container } = renderAt(390)
    expect(container.querySelectorAll('tr')).toHaveLength(4)
  })
})
