// @vitest-environment jsdom
/**
 * `itemTemplate.subPrimaryPlacement: inline` (two translated parts on one line, "Name · Met") and `itemTemplate.trailingText`
 * (a note of its own at the row's end, after `subSecondaryText`) on a default row. Unset, a row draws what it drew before.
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
  { name: 'Name', nameKey: 'test.row.name', ns: 'platform', state: 'Met', stateKey: 'test.row.met', version: '1.3.0' },
  { name: 'Plain', ns: 'default', state: '' },
]
const template: ItemTemplate = {
  primaryText: '{name}',
  primaryTextKeyField: 'nameKey',
  subPrimaryText: '{state}',
  subPrimaryTextKeyField: 'stateKey',
  subSecondaryText: '{ns}',
}

const draw = (extra: Partial<ItemTemplate>) => render(
  <MemoryRouter><App><ListView itemTemplate={{ ...template, ...extra }} items={items} rowKey='joined' /></App></MemoryRouter>,
).container
const rowsOf = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.ant-list-item')]

describe('subPrimaryPlacement', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.row.met': 'Met', 'test.row.name': 'Cluster' })
    i18n.addResources('it', 'translation', { 'test.row.met': 'Soddisfatto', 'test.row.name': 'Cluster IT' })
    await setLocale('en')
  })
  afterEach(cleanup)

  it('unset and below: the part is under the title, as it was', () => {
    [{}, { subPrimaryPlacement: 'below' as const }].forEach((extra) => {
      const [first] = rowsOf(draw(extra))
      expect(first.querySelector('[class*="metaTitle"]')?.textContent).toBe('Cluster')
      expect(first.querySelector('[class*="metaDescription"]')?.textContent).toBe('Met')
      cleanup()
    })
  })

  it('inline: both parts on the title line, joined by a dot, each in the viewer\'s language', async () => {
    const [first] = rowsOf(draw({ subPrimaryPlacement: 'inline' }))
    expect(first.querySelector('[class*="metaTitle"]')?.textContent).toBe('Cluster · Met')
    expect(first.querySelector('[class*="metaDescription"]')).toBeNull()
    cleanup()
    await setLocale('it')
    expect(rowsOf(draw({ subPrimaryPlacement: 'inline' }))[0].querySelector('[class*="metaTitle"]')?.textContent).toBe('Cluster IT · Soddisfatto')
  })

  it('inline with nothing to join: the title alone, no dangling dot', () => {
    const [, second] = rowsOf(draw({ subPrimaryPlacement: 'inline' }))
    expect(second.querySelector('[class*="metaTitle"]')?.textContent).toBe('Plain')
  })
})

describe('trailingText', () => {
  afterEach(cleanup)

  it('unset: no trailing note', () => {
    const [first] = rowsOf(draw({}))
    expect(first.querySelector('[class*="trailing"]')).toBeNull()
  })

  it('a slot of its own beside the namespace, after it, only where it resolves', () => {
    const [first, second] = rowsOf(draw({ trailingText: '{version}' }))
    const line = first.querySelector('[class*="endLine"]')!
    expect([...line.children].map((child) => child.textContent)).toEqual(['platform', '1.3.0'])
    expect(second.querySelector('[class*="trailing"]')).toBeNull()
  })
})
