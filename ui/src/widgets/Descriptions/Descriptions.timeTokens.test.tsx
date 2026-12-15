// @vitest-environment jsdom
/**
 * A time token inside an item's value ({moment:<ISO>}, {ago:<ISO>}), as Paragraph and Alert resolve them: the
 * RESTAction writes "by ada, {moment:2026-12-11T07:30:00Z}" and the item shows the time, in the sentence it sits
 * in, as a <time> with the instant. Text with no token, and a token whose time does not parse, is shown as it came.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatMoment } from '../../utils/dateFormat'

import Descriptions from './Descriptions'
import type { DescriptionsWidgetData } from './Descriptions'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
const NOW = Date.parse('2026-11-25T15:00:00Z')
beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const WHEN = '2026-12-11T07:30:00Z'
const view = (items: DescriptionsWidgetData['items'], variant?: 'form') => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='d2' widgetData={{ items, ...(variant ? { variant } : {}) }} />
  </MemoryRouter>,
)

describe('Descriptions time tokens in a value', () => {
  it('a {moment:} token inside a sentence is written as the time', () => {
    const { container } = view([{ label: 'Submitted', value: `by ada, {moment:${WHEN}}` }])
    expect(container.textContent).toContain(`by ada, ${formatMoment(WHEN)}`)
    expect(container.textContent).not.toContain('{moment:')
    expect(container.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-11T07:30:00.000Z')
  })

  it('an {ago:} token reads as how long ago', () => {
    view([{ label: 'Updated', value: '{ago:2026-11-25T14:08:00Z}' }])
    expect(screen.getByText('52 minutes ago').tagName).toBe('TIME')
  })

  it('the form variant writes it the same way', () => {
    const { container } = view([{ label: 'Submitted', value: `by ada, {moment:${WHEN}}` }], 'form')
    expect(container.textContent).toContain(`by ada, ${formatMoment(WHEN)}`)
  })

  it('a token inside a link stays a link', () => {
    view([{ href: '/x', label: 'Run', value: '{ago:2026-11-25T14:08:00Z}' }])
    expect(screen.getByRole('link', { name: '52 minutes ago' }).getAttribute('href')).toBe('/x')
  })

  it('text with no token, or a token whose time does not parse, is shown as it came', () => {
    const { container } = view([{ label: 'A', value: 'by ada' }, { label: 'B', value: 'at {moment:not-a-time}' }])
    expect(container.textContent).toContain('by ada')
    expect(container.textContent).toContain('at {moment:not-a-time}')
    expect(container.querySelector('time')).toBeNull()
  })

  it('an item with a format keeps it', () => {
    view([{ format: 'ago', label: 'Updated', value: '2026-11-25T14:08:00Z' }])
    expect(screen.getByText('52 minutes ago').tagName).toBe('TIME')
  })
})
