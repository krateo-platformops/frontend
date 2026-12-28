// @vitest-environment jsdom
/**
 * Two cues that a list draws for every page alike:
 *  - a stats tile that leads somewhere shows an arrow at rest (not only on hover), and a tile that does not, none;
 *  - a card's status glyph whose reason is only a tooltip takes keyboard focus and carries that reason as its name.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'
import styles from './ListView.module.css'

library.add(faCheck)

const show = (itemTemplate: ItemTemplate, items: unknown[]) => render(
  <MemoryRouter><App><ListView itemTemplate={itemTemplate} items={items} rowKey='k' /></App></MemoryRouter>,
)

describe('stats tile that leads somewhere', () => {
  afterEach(() => { cleanup() })
  const tile: ItemTemplate = { primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}' }
  const items = [{ label: 'Open incidents', value: 4 }]

  it('shows an arrow, hidden from a reader, when the tile has a route', () => {
    show({ ...tile, navigateTo: '/incidents' }, items)
    const arrows = document.querySelectorAll(`.${styles.statGo}`)
    expect(arrows).toHaveLength(1)
    expect(arrows[0].getAttribute('aria-hidden')).toBe('true')
  })

  it('control: a tile with no route has no arrow', () => {
    show(tile, items)
    expect(document.querySelectorAll(`.${styles.statGo}`)).toHaveLength(0)
  })
})

describe('card status glyph with a tooltip reason', () => {
  afterEach(() => { cleanup() })
  const card = (tooltip: string): ItemTemplate => ({ primaryText: '{name}', rowVariant: 'card', status: { color: 'green', icon: 'fa-check', tooltip } })
  const items = [{ name: 'webapp', why: 'Ready: all checks pass' }]

  it('is focusable and named by its reason', () => {
    show(card('{why}'), items)
    const glyph = screen.getByText('Ready: all checks pass').parentElement as HTMLElement
    expect(glyph.getAttribute('tabindex')).toBe('0')
  })

  it('control: a glyph with no reason is plain decoration, not a tab stop', () => {
    show(card(''), items)
    expect(document.querySelector('[tabindex]')).toBeNull()
    expect(document.querySelector(`.${styles.cardStatus}`)?.getAttribute('tabindex')).toBeNull()
  })
})
