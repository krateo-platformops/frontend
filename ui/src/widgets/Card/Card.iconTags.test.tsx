// @vitest-environment jsdom
/**
 * The icon beside the header's `extra`, not over it (frontend#1539): floated into the top-right corner it covered the `extra`.
 * The tags drawn without a footer too (frontend#1536): they were only drawn as part of one.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('../../components/RefChild', () => ({ default: () => <span data-child /> }))

import Card from './Card'

afterEach(() => { cleanup() })

const renderCard = (data: Record<string, unknown>) => render(
  <MemoryRouter>
    <App>
      <Card resourcesRefs={{ items: [] }} uid='c1' widget={{} as never} widgetData={{ items: [{ resourceRefId: 'text' }], title: 'Database', ...data }} />
    </App>
  </MemoryRouter>,
).container

const icon = { color: 'blue', name: 'fa-database' }

describe('Card icon and extra', () => {
  it('with an extra, the icon is in the header\'s right side, before the extra, and not floated', () => {
    const container = renderCard({ extra: 'Updated today', icon })
    const extra = container.querySelector('.ant-card-extra') as HTMLElement

    expect(extra.querySelector('[class*="iconInline"]')).not.toBeNull()
    expect(extra.firstElementChild?.className).toMatch(/iconInline/)
    expect(extra.textContent).toContain('Updated today')
    expect(container.querySelector('[class*="iconFloat"]')).toBeNull()
  })

  it('without an extra, the icon floats into the corner as before', () => {
    const container = renderCard({ icon })

    expect(container.querySelector('[class*="iconFloat"]')).not.toBeNull()
    expect(container.querySelector('[class*="iconInline"]')).toBeNull()
  })
})

describe('Card tags', () => {
  it('are drawn without a footer', () => {
    const container = renderCard({ tags: ['beta', 'internal'] })
    const tags = [...container.querySelectorAll('.ant-tag')].map((tag) => tag.textContent)

    expect(tags).toEqual(['beta', 'internal'])
  })

  it('are drawn with a footer, beside it', () => {
    const container = renderCard({ footer: [{ resourceRefId: 'link' }], tags: ['beta'] })

    expect([...container.querySelectorAll('.ant-tag')].map((tag) => tag.textContent)).toEqual(['beta'])
  })

  it('a card with only tags under its header keeps a body for them', () => {
    expect(renderCard({ extra: 'x', items: [], tags: ['beta'] }).querySelector('.ant-card-body')).not.toBeNull()
  })
})
