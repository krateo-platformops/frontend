// @vitest-environment jsdom
/**
 * A row with a `hint` (the small technical text at its right) is named by a person-readable label at its left, drawn in the panel's normal font (the
 * `named` class); a row without a hint is named by the technical value itself and keeps the monospace. A general rule of the Select: nothing here knows what a
 * tenant is. The fonts themselves are CSS; this holds the class each row gets, which is what decides them.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SelectWidgetData } from './Select'
import Select from './Select'

vi.stubGlobal('ResizeObserver', class {
  constructor(private readonly callback: ResizeObserverCallback) {}
  disconnect = vi.fn()
  observe = (target: Element) => { queueMicrotask(() => this.callback([{ target } as ResizeObserverEntry], this)) }
  unobserve = vi.fn()
})
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 400 })

afterEach(() => { cleanup() })

const widgetData = {
  allowClear: true,
  label: 'Namespaces',
  mode: 'multiple',
  name: 'projects',
  options: [
    { hint: 'team-a', label: 'Acme Payments', value: 'team-a' },
    { label: 'team-c', value: 'team-c' },
  ],
  placeholder: 'All namespaces',
  queryParam: 'projects',
} as unknown as SelectWidgetData

const labelOf = (text: string) => [...document.querySelectorAll('.ant-select-dropdown span[title]')].find((node) => node.textContent === text) as HTMLElement

describe('the name of a row', () => {
  it('is in the normal font when the row has a hint, and in monospace when it has none', () => {
    render(<MemoryRouter initialEntries={['/']}><Select resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={widgetData} /></MemoryRouter>)
    fireEvent.mouseDown(document.querySelector('.ant-select')!)
    expect(labelOf('Acme Payments').className).toMatch(/named/)
    expect(labelOf('team-c').className).not.toMatch(/named/)
  })
})
