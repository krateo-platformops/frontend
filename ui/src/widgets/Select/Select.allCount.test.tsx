// @vitest-environment jsdom
/**
 * `allCount`: the figure beside the top "all" row is the author's number when one is set (several rows can stand for one item), else what it
 * always was, the number of rows. A pinned `standalone` option still draws no figure.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

const ROWS = [
  { hint: 'pay-dev', label: 'Pay', value: 'pay-dev' },
  { hint: 'pay-prod', label: 'Pay', value: 'pay-prod' },
  { label: 'Shop', value: 'shop' },
]
const PINNED = { label: 'Platform', standalone: true, value: '~platform' }

const data = (over: Partial<SelectWidgetData> = {}) => ({
  allowClear: true,
  mode: 'multiple',
  name: 'projects',
  options: ROWS,
  panelHeading: false,
  placeholder: 'Everything',
  queryParam: 'projects',
  ...over,
}) as unknown as SelectWidgetData

const show = (over: Partial<SelectWidgetData> = {}) => {
  render(
    <MemoryRouter initialEntries={['/p']}>
      <Select resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={data(over)} />
    </MemoryRouter>,
  )
  fireEvent.mouseDown(document.querySelector('.ant-select')!)
}
const master = () => screen.getByRole('button', { name: /Everything/ }).textContent

afterEach(() => { cleanup() })

describe('allCount', () => {
  it('three rows standing for two items: the figure is the author\u2019s two', () => {
    show({ allCount: 2 })
    expect(master()).toBe('✓Everything2')
  })

  it('control: without the field the figure is the number of rows, as before', () => {
    show()
    expect(master()).toBe('✓Everything3')
  })

  it('a figure of zero is drawn (zero is a number, not absence)', () => {
    show({ allCount: 0 })
    expect(master()).toBe('✓Everything0')
  })

  it('with a pinned standalone option no figure is drawn, set or not', () => {
    show({ allCount: 2, options: [...ROWS, PINNED] })
    expect(master()).toBe('✓Everything')
    cleanup()
    show({ options: [...ROWS, PINNED] })
    expect(master()).toBe('✓Everything')
  })
})
