// @vitest-environment jsdom
/**
 * The namespace menu (R24): tenants under a heading with a note, ONE entry for a whole class ("Platform", `standalone`) pinned below the
 * scrolling list so it is always in view, a search field from `searchFrom` options, and a closed control that names the pinned entry
 * beside the others ("Platform and 2 tenants"). All of it is general fields of the Select: nothing here knows what a tenant is.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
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

const tenants = (count: number) => Array.from({ length: count }, (_, index) => ({
  group: 'Tenants',
  ...(index === 0 ? { groupNote: 'Each tenant is a namespace.' } : {}),
  label: `Tenant ${String.fromCharCode(65 + (index % 26))}${index}`,
  value: `t-${index}`,
}))
const PLATFORM = { hint: 'the platform’s own namespaces', label: 'Platform', standalone: true, value: '~platform' }

const data = (count: number, over: Partial<SelectWidgetData> = {}) => ({
  allowClear: true,
  label: 'Tenants',
  mode: 'multiple',
  name: 'projects',
  options: [...tenants(count), PLATFORM],
  panelHeading: false,
  placeholder: 'Everything',
  queryParam: 'projects',
  searchFrom: 12,
  searchPlaceholder: 'Search {count} tenants',
  summary: '{count} tenants',
  summaryWith: '{standalone} and {rest}',
  ...over,
}) as unknown as SelectWidgetData

const Address = () => <output>{useLocation().search}</output>
const show = (count: number, search = '', over: Partial<SelectWidgetData> = {}) => render(
  <MemoryRouter initialEntries={[`/dashboard${search}`]}>
    <Select resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={data(count, over)} />
    <Address />
  </MemoryRouter>,
)
const open = () => { fireEvent.mouseDown(document.querySelector('.ant-select')!) }
const closed = () => document.querySelector('.ant-select-content')?.textContent ?? ''
const panel = () => document.querySelector('.ant-select-dropdown') as HTMLElement

afterEach(() => { cleanup() })

describe('a standalone option', () => {
  it('is pinned below the list, outside what scrolls, and not drawn inside the list', () => {
    show(5)
    open()
    const pinned = within(panel()).getByRole('button', { name: /Platform/ })
    expect(pinned.closest('.ant-select-item, .rc-virtual-list, [role=listbox]')).toBeNull()
  })

  it('has no figure beside the top entry (all is more than the options listed)', () => {
    show(5)
    open()
    expect(screen.getByRole('button', { name: /Everything/ }).textContent).toBe('✓Everything')
  })

  it('ticks, and Apply writes it to the address with the others', () => {
    show(5)
    open()
    fireEvent.click(within(panel()).getByRole('button', { name: /Platform/ }))
    expect(within(panel()).getByRole('button', { name: /Platform/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /^Apply/ }))
    expect(screen.getByRole('status').textContent).toBe('?projects=~platform')
  })

  it('is named beside the others in the closed control', () => {
    show(5, '?projects=~platform,t-1,t-2')
    expect(closed()).toBe('Platform and 2 tenants')
  })

  it('is named alone when it is the only one picked', () => {
    show(5, '?projects=~platform')
    expect(closed()).toBe('Platform')
  })

  it('names one other tenant by its own label', () => {
    show(5, '?projects=~platform,t-1')
    expect(closed()).toBe('Platform and Tenant B1')
  })

  it('without a summaryWith the closed control counts them all, as before', () => {
    show(5, '?projects=~platform,t-1,t-2', { summaryWith: undefined })
    expect(closed()).toBe('3 tenants')
  })

  it('control: with no standalone option the top entry carries its figure and nothing is pinned', () => {
    show(5, '', { options: tenants(5) })
    open()
    expect(screen.getByRole('button', { name: /Everything/ }).textContent).toBe('✓Everything5')
    expect(within(panel()).queryByRole('button', { name: /Platform/ })).toBeNull()
  })
})

describe('a heading note and the search', () => {
  it('draws the note under the heading', () => {
    show(5)
    open()
    expect(panel().textContent).toContain('Each tenant is a namespace.')
  })

  it('has a search field from searchFrom options on, saying how many', () => {
    show(12)
    open()
    expect((within(panel()).getByRole('textbox') as HTMLInputElement).placeholder).toBe('Search 12 tenants')
  })

  it('has none below searchFrom', () => {
    show(11)
    open()
    expect(within(panel()).queryByRole('textbox')).toBeNull()
  })

  it('has none when searchFrom is absent', () => {
    show(30, '', { searchFrom: undefined })
    open()
    expect(within(panel()).queryByRole('textbox')).toBeNull()
  })

  it('narrows the list as you type, and keeps the pinned entry', () => {
    show(30)
    open()
    fireEvent.change(within(panel()).getByRole('textbox'), { target: { value: 'b3' } })
    const shown = [...document.querySelectorAll('.ant-select-item-option')].filter((row) => !row.className.includes('hidden')).map((row) => row.textContent)
    expect(shown.some((text) => text?.includes('B3'))).toBe(true)
    expect(shown.some((text) => text?.includes('A0'))).toBe(false)
    expect(within(panel()).getByRole('button', { name: /Platform/ })).toBeTruthy()
  })
})
