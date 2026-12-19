// @vitest-environment jsdom
/**
 * `itemTemplate.secondaryTextColor`: the colour of the secondary pill, apart from the row's own `color` (the dot's). Absent, the
 * pill takes the row's colour as it always did; set, a search hit's type pill stays neutral while the dot and the state pill carry
 * the state's colour.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { resolveRow, type ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const view = (itemTemplate: ItemTemplate, items: unknown[]) => (
  <MemoryRouter><App><ListView itemTemplate={itemTemplate} items={items} rowKey='k' /></App></MemoryRouter>
)
const base: ItemTemplate = {
  color: { map: { failed: 'red', healthy: 'green' }, value: '{tone}' },
  iconVariant: 'dot',
  primaryText: '{name}',
  secondaryText: '{type}',
  secondaryTextAsTag: true,
}
const failed = [{ k: 1, name: 'payments-cache', tone: 'failed', type: 'Composition' }]
const pillStyle = (text: string) => (screen.getByText(text).closest('.ant-tag') as HTMLElement).getAttribute('style')

afterEach(cleanup)

describe('secondaryTextColor', () => {
  it('absent: the pill takes the row colour, as before', () => {
    render(view(base, failed))
    const row = resolveRow(base, failed[0])
    expect(row.secondaryTextColor).toBeUndefined()
    const plain = pillStyle('Composition')
    cleanup()
    render(view({ ...base, secondaryTextColor: { default: 'gray' } }, failed))
    expect(pillStyle('Composition')).not.toBe(plain)
  })

  it('set: the pill takes its own colour, whatever the state, while the dot keeps the state colour', () => {
    const template = { ...base, secondaryTextColor: { default: 'gray' } }
    render(view(template, failed))
    const failedStyle = pillStyle('Composition')
    cleanup()
    render(view(template, [{ k: 1, name: 'payments-db', tone: 'healthy', type: 'Composition' }]))
    expect(pillStyle('Composition')).toBe(failedStyle)
    expect(resolveRow(template, failed[0]).color).toBe('red')
    expect(resolveRow(template, failed[0]).secondaryTextColor).toBe('gray')
  })

  it('a map picks the pill colour from the item like `color` does', () => {
    const template = { ...base, secondaryTextColor: { default: 'gray', map: { Cluster: 'blue' }, value: '{type}' } }
    expect(resolveRow(template, { type: 'Cluster' }).secondaryTextColor).toBe('blue')
    expect(resolveRow(template, { type: 'Composition' }).secondaryTextColor).toBe('gray')
  })
})
