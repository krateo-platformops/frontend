// @vitest-environment jsdom
/**
 * A card row draws a description block only when it has a description: a block with no text kept a 3em minimum height and showed
 * as a blank band in cards with a short text or none (the grid's own stretching keeps the cards of a row equal; the footer is
 * pushed to the bottom by margin-top:auto). A list with a `header` and a `grid` carries the class that gives its first row the gutter.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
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

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

afterEach(() => { cleanup() })

const itemTemplate = { description: '{desc}', primaryText: '{name}', rowVariant: 'card', subSecondaryText: '{ref}' } as unknown as ItemTemplate
const items = [{ desc: 'With text', name: 'a', ref: 'x' }, { desc: '', name: 'b', ref: 'y' }, { name: 'c', ref: 'z' }]

const mount = (extra: Record<string, unknown> = {}) => render(
  <MemoryRouter>
    <App>
      <ListView itemTemplate={itemTemplate} items={items} rowKey='name' {...extra as object} />
    </App>
  </MemoryRouter>,
).container

describe('a card row without a description', () => {
  it('draws the description block for the card that has text, and none for the cards that have none', () => {
    const container = mount()
    expect(container.querySelectorAll('[class*="_cardDesc_"]')).toHaveLength(1)
    expect(container.querySelectorAll('.ant-card')).toHaveLength(3)
  })

  it('still draws the footer of a card that has no text', () => {
    expect(mount().querySelectorAll('[class*="_cardFoot_"]')).toHaveLength(3)
  })
})

describe('a grid with a header', () => {
  it('carries the class that gives its first row the gutter under the header', () => {
    expect(mount({ grid: { column: 3, gutter: 16 }, header: 'Blueprints' }).querySelector('.ant-list')!.className).toMatch(/headedGrid/)
  })

  it('does not, without a header or without a grid', () => {
    expect(mount({ grid: { column: 3, gutter: 16 } }).querySelector('.ant-list')!.className).not.toMatch(/headedGrid/)
    expect(mount({ header: 'Blueprints' }).querySelector('.ant-list')!.className).not.toMatch(/headedGrid/)
  })
})
