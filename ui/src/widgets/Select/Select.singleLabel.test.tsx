// @vitest-environment jsdom
/**
 * A single-choice Select standing on a page, outside any Form, has an accessible name: its own label.
 * Form.Item ties a label to its control only when a Form supplies the field id, so a page-level picker
 * (the namespace scope of an access page) was a combobox with no name (axe `label`, critical).
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Select, { type SelectWidgetData } from './Select'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))

afterEach(cleanup)

const single: SelectWidgetData = {
  label: 'Namespace · grant scope',
  name: 'ns',
  options: [{ label: 'team-alpha', value: 'team-alpha' }],
  placeholder: 'krateo-system (default)',
  size: 'small',
}

const renderSelect = (widgetData: SelectWidgetData) => render(
  <MemoryRouter>
    <AntdApp>
      <Select resourcesRefs={{ items: [] }} uid='ns' widgetData={widgetData} />
    </AntdApp>
  </MemoryRouter>,
)

describe('single-choice Select outside a Form', () => {
  it('is named by its label', () => {
    renderSelect(single)
    // The attribute itself: a label element beside the control names it in jsdom, and not in the page, where the
    // field id Form.Item would use is not on the input.
    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBe('Namespace · grant scope')
  })

  it('falls back to the placeholder, then the field name, when it has no label', () => {
    renderSelect({ ...single, label: undefined })
    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBe('krateo-system (default)')
    cleanup()
    renderSelect({ ...single, label: undefined, placeholder: undefined })
    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBe('ns')
  })
})
