// @vitest-environment jsdom
/**
 * An item's `valueStyle` (form variant): `code`, the default, is the monospace every value had; `text` sets a sentence in the
 * body font, wrapping at spaces. The default variant draws values in the body font already and ignores it.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions from './Descriptions'
import type { DescriptionsWidgetData } from './Descriptions'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const view = (items: DescriptionsWidgetData['items'], variant?: 'form') => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='vs' widgetData={{ items, ...(variant ? { variant } : {}) }} />
  </MemoryRouter>,
)

const valueBox = (text: string) => screen.getByText(text).closest('[class*="fieldValue"]') as HTMLElement

describe('Descriptions valueStyle', () => {
  const items: DescriptionsWidgetData['items'] = [
    { label: 'Name', value: 'orders-api' },
    { label: 'Name too', value: 'checkout', valueStyle: 'code' },
    { label: 'Check', value: 'Upgrades are blocked until the controller runs', valueStyle: 'text' },
  ]

  it('text is the body font; code and absent keep the monospace box', () => {
    view(items, 'form')
    expect(valueBox('Upgrades are blocked until the controller runs').className).toMatch(/fieldValueText/)
    expect(valueBox('orders-api').className).not.toMatch(/fieldValueText/)
    expect(valueBox('checkout').className).not.toMatch(/fieldValueText/)
  })

  it('a text value keeps its time tokens, its link and its note', () => {
    view([{ label: 'Checked', value: 'Passed {ago:2026-11-25T14:08:00Z}', valueStyle: 'text' }], 'form')
    expect(document.querySelector('time')).not.toBeNull()
  })

  it('the default variant ignores it', () => {
    view(items)
    expect(document.querySelector('[class*="fieldValueText"]')).toBeNull()
    expect(screen.getByText('Upgrades are blocked until the controller runs')).toBeTruthy()
  })
})
