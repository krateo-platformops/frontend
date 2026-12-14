// @vitest-environment jsdom
/**
 * A card row's meta pill (subPrimaryText, `.verBadge`) stays inside its card: a value longer than the
 * card (the dashboard's "Blueprint install failures, ClickHouse disk below 20% free, …") ends in an
 * ellipsis inside the pill, the whole of it in the pill's title, instead of running past the card and
 * the panel around it (or being cut at the edge, or hidden behind a scroll). jsdom does no layout, so
 * the rule is read from the stylesheet, and the render checks the pill is the element that carries it.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { ListView } from './ListView'

const LONG = 'Blueprint install failures, ClickHouse disk below 20% free, Snowplow cache cold, and 1 more'

afterEach(() => { cleanup() })

describe('Listy card row — the meta pill', () => {
  it('the long meta is the pill, the card holds it', () => {
    const { container } = render(
      <MemoryRouter><App>
        <ListView itemTemplate={{ navigateTo: '{href}', primaryText: '{title}', rowVariant: 'card', secondaryText: '{tag}', subPrimaryText: '{meta}' }} items={[{ href: '/alerts', meta: LONG, tag: 'Firing', title: '4 alerts firing' }]} rowKey='title' />
      </App></MemoryRouter>,
    )
    const pill = [...container.querySelectorAll('span')].find((span) => span.textContent === LONG)
    expect(pill?.className).toMatch(/verBadge/)
  })

  it('the text carries the whole value as its title, to end in an ellipsis', () => {
    const { container } = render(
      <MemoryRouter><App>
        <ListView itemTemplate={{ navigateTo: '{href}', primaryText: '{title}', rowVariant: 'card', secondaryText: '{tag}', subPrimaryText: '{meta}' }} items={[{ href: '/alerts', meta: LONG, tag: 'Firing', title: '4 alerts firing' }]} rowKey='title' />
      </App></MemoryRouter>,
    )
    const text = container.querySelector('[class*="verBadge"] [class*="clipped"]')
    expect(text?.getAttribute('title')).toBe(LONG)
  })

  it('shrinks to the meta line and ends in an ellipsis, on one line', () => {
    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = sheet.match(/\.verBadge\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/min-width:\s*0;/)
    expect(rule).toMatch(/max-width:\s*100%;/)
    expect(rule).toMatch(/overflow:\s*hidden;/)
    expect(rule).toMatch(/white-space:\s*nowrap;/)
    expect(rule).not.toMatch(/flex:\s*none;/)
    expect(rule).not.toMatch(/overflow-x:\s*auto;/)
    const clip = sheet.match(/\.clipped\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(clip).toMatch(/text-overflow:\s*ellipsis;/)
    expect(clip).toMatch(/overflow:\s*hidden;/)
  })
})
