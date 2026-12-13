// @vitest-environment jsdom
/**
 * axe `aria-required-children` (critical) on every page whose tabs overflow the bar (six tabs at 390px):
 * antd draws its "…" overflow button INSIDE the `role=tablist` element, and a tablist may own only tabs.
 * The button is taken out of the accessibility tree and the Tab order (the arrow keys already reach every
 * tab), so the tablist's only accessible children are its tabs.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as UtilsModule from '../../utils/utils'

import Tabs, { type TabsWidgetData } from './Tabs'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div data-testid='wr' /> }))
vi.mock('../../utils/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof UtilsModule>()),
  getEndpointUrl: () => 'http://example.test/endpoint',
}))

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
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

const widgetData: TabsWidgetData = {
  allowedResources: ['cols'],
  items: ['Overview', 'Policies', 'Sessions', 'Tools', 'Cost', 'Settings'].map((label) => ({ label, resourceRefId: label })),
}

afterEach(cleanup)

describe('Tabs — the overflow button is not a child of the tablist', () => {
  it('hides the overflow button from the accessibility tree and the Tab order', () => {
    const { container } = render(<Tabs resourcesRefs={{ items: [] }} uid='agents' widgetData={widgetData} />)
    // The patch finds the button by the id rc-tabs derives from the `id` prop. If an antd / rc-tabs upgrade
    // stops rendering a button under `<id>-more`, the effect silently does nothing: fail here instead.
    const more = container.querySelector('button[aria-haspopup="listbox"]')
    expect(more, 'rc-tabs no longer renders its overflow button: Tabs.tsx patch needs replacing').not.toBeNull()
    expect(more?.id, 'the button is no longer named <id>-more: Tabs.tsx cannot find it').toMatch(/-more$/)
    expect(container.querySelector('[role="tablist"]')?.contains(more)).toBe(true)
    expect(more!.getAttribute('aria-hidden')).toBe('true')
    expect(more!.getAttribute('tabindex')).toBe('-1')
  })

  it('leaves only tabs inside the tablist', () => {
    render(<Tabs resourcesRefs={{ items: [] }} uid='agents' widgetData={widgetData} />)
    const tablist = screen.getByRole('tablist')
    expect(within(tablist).getAllByRole('tab')).toHaveLength(6)
    expect(within(tablist).queryByRole('button')).toBeNull()
  })
})
