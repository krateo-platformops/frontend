// @vitest-environment jsdom
/**
 * `itemTemplate.subSecondaryPlacement: detail`: a detail line under `subPrimaryText` (an arrow, then the line), and the row's end text on the
 * title's line. A row with no detail text, and `left` / `right` / unset, draw what they drew before.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../../i18n'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const items = [
  { date: '24 Dec', hint: 'Edit its values', hintKey: 'test.detail.hint', message: 'template refused', name: 'ChartRenderable' },
  { date: '23 Dec', hint: '', message: 'resolved', name: 'ApiResolved' },
]
const template: ItemTemplate = {
  primaryText: '{name}',
  secondaryText: '{date}',
  subPrimaryText: '{message}',
  subSecondaryText: '{hint}',
  subSecondaryTextKeyField: 'hintKey',
}

const draw = (extra: Partial<ItemTemplate>) => render(
  <MemoryRouter><App><ListView itemTemplate={{ ...template, ...extra }} items={items} rowKey='detail' /></App></MemoryRouter>,
).container
const rowsOf = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.ant-list-item')]

describe('subSecondaryPlacement: detail', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.detail.hint': 'Edit its values' })
    i18n.addResources('it', 'translation', { 'test.detail.hint': 'Modifica i suoi valori' })
    await setLocale('en')
  })
  afterEach(cleanup)

  it('the detail line is under the message, after an arrow that is not read', () => {
    const [first] = rowsOf(draw({ subSecondaryPlacement: 'detail' }))
    const description = first.querySelector('[class*="metaDescription"]')!
    expect(description.textContent).toBe('template refused↳Edit its values')
    const line = description.querySelector('[class*="detailLine"]')!
    expect(line.textContent).toBe('↳Edit its values')
    expect(line.querySelector('[class*="detailArrow"]')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('the end text is on the title line, and the row has no end column', () => {
    const [first] = rowsOf(draw({ subSecondaryPlacement: 'detail' }))
    const title = first.querySelector('[class*="metaTitle"]')!
    expect(title.querySelector('[class*="titleText"]')?.textContent).toBe('ChartRenderable')
    expect(title.textContent).toBe('ChartRenderable24 Dec')
    const ends = first.querySelectorAll('[class*="extra"]')
    expect(ends).toHaveLength(1)
    expect(title.contains(ends[0])).toBe(true)
  })

  it('the line is in the viewer\'s language', async () => {
    await setLocale('it')
    const [first] = rowsOf(draw({ subSecondaryPlacement: 'detail' }))
    expect(first.querySelector('[class*="detailLine"]')?.textContent).toBe('↳Modifica i suoi valori')
  })

  it('a row with no detail text has no detail line, and its end text is on the title line like the others', () => {
    const [, second] = rowsOf(draw({ subSecondaryPlacement: 'detail' }))
    expect(second.querySelector('[class*="detailLine"]')).toBeNull()
    const title = second.querySelector('[class*="metaTitle"]')!
    expect(title.querySelector('[class*="titleLine"]')).not.toBeNull()
    expect(title.textContent).toBe('ApiResolved23 Dec')
  })

  it('left, right and unset are as they were: the end text at the end, no detail line, no title line', () => {
    [{}, { subSecondaryPlacement: 'left' as const }, { subSecondaryPlacement: 'right' as const }].forEach((extra) => {
      const [first] = rowsOf(draw(extra))
      expect(first.querySelector('[class*="detailLine"]')).toBeNull()
      expect(first.querySelector('[class*="titleLine"]')).toBeNull()
      expect(first.querySelector('[class*="extra"]')?.textContent).toContain('24 Dec')
      cleanup()
    })
  })
})
