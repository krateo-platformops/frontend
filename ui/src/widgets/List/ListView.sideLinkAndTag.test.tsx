// @vitest-environment jsdom
/**
 * `itemTemplate.linkText` / `linkTo` (a link at the row's right-hand end that goes to a place of its own) and
 * `itemTemplate.extraTag` (a second pill beside the first). Both are optional: a template without them draws
 * the row it always drew.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { resolveRow, type ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const Where = () => <span data-testid='where'>{useLocation().pathname}</span>
const view = (itemTemplate: ItemTemplate, items: unknown[]) => (
  <MemoryRouter initialEntries={['/search']}>
    <App>
      <Where />
      <ListView itemTemplate={itemTemplate} items={items} rowKey='k' />
    </App>
  </MemoryRouter>
)
const base: ItemTemplate = { navigateTo: '/hit/{name}', primaryText: '{name}', secondaryText: '{type}', secondaryTextAsTag: true }

afterEach(() => { cleanup() })

describe('Listy linkText / linkTo', () => {
  const template: ItemTemplate = { ...base, linkText: 'Open in Marketplace →', linkTo: '{to}' }

  it('draws the words as a link to the row\'s own destination, beside the row', () => {
    render(view(template, [{ name: 'pg', to: '/marketplace/pg', type: 'Blueprint' }]))
    const link = screen.getByRole('link', { name: 'Open in Marketplace →' })
    expect(link.getAttribute('href')).toBe('/marketplace/pg')
  })

  it('a click goes through the router to that destination and does not also open the row', () => {
    render(view(template, [{ name: 'pg', to: '/marketplace/pg', type: 'Blueprint' }]))
    fireEvent.click(screen.getByRole('link', { name: 'Open in Marketplace →' }))
    expect(screen.getByTestId('where').textContent).toBe('/marketplace/pg')
  })

  it('an http(s) URL opens in a new tab with noopener noreferrer', () => {
    render(view(template, [{ name: 'pg', to: 'https://example.com/docs', type: 'Blueprint' }]))
    const link = screen.getByRole('link', { name: 'Open in Marketplace →' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  // eslint-disable-next-line no-script-url -- the value under test: a link from the data must not follow it
  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.example/x', 'ftp://x/y'])('%s is not a link: the words are text', (to) => {
    render(view(template, [{ name: 'pg', to, type: 'Blueprint' }]))
    expect(screen.queryByRole('link', { name: 'Open in Marketplace →' })).toBeNull()
    expect(screen.getByText('Open in Marketplace →')).toBeTruthy()
  })

  it('a row whose destination resolves empty has no link', () => {
    render(view(template, [{ name: 'pg', type: 'Blueprint' }]))
    expect(screen.queryByText('Open in Marketplace →')).toBeNull()
  })

  it('placeholders in the words resolve against the item', () => {
    render(view({ ...template, linkText: 'Open {type} →' }, [{ name: 'pg', to: '/x', type: 'Blueprint' }]))
    expect(screen.getByRole('link', { name: 'Open Blueprint →' })).toBeTruthy()
  })
})

describe('Listy extraTag', () => {
  const template: ItemTemplate = { ...base, extraTag: { color: { map: { Ready: 'green' }, value: '{state}' }, text: '{state}' } }

  it('draws a second pill beside the first, one per row that has a state', () => {
    const { container } = render(view(template, [{ name: 'a', state: 'Ready', type: 'Blueprint' }, { name: 'b', type: 'Blueprint' }]))
    const rows = [...container.querySelectorAll('li')]
    expect(rows[0].querySelectorAll('.ant-tag').length).toBe(2)
    expect(rows[0].querySelectorAll('.ant-tag')[1].textContent).toBe('Ready')
    expect(rows[1].querySelectorAll('.ant-tag').length).toBe(1)
  })

  it('without extraTag the row is the one it always was', () => {
    const { container } = render(view(base, [{ name: 'a', state: 'Ready', type: 'Blueprint' }]))
    expect(container.querySelectorAll('.ant-tag').length).toBe(1)
  })
})

describe('resolveRow', () => {
  it('leaves link and extraTag absent for a template without them', () => {
    const row = resolveRow(base, { name: 'a', type: 'T' })
    expect(row.link).toBeUndefined()
    expect(row.extraTag).toBeUndefined()
  })
})
