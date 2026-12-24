// @vitest-environment jsdom
/**
 * A time token in a PageHeader tag's label (`{date:2026-12-12}`) is written as the time, as it is in the Tag widget and Card.extra; by catalog key
 * with the token as a parameter too. A tag with no token is the text it was.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys } from '../../i18n'

import PageHeader from './PageHeader'
import type { PageHeaderWidgetData } from './PageHeader'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div data-testid='action' /> }))
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.pill.expired': 'Test expired on {when}' }, true, true)
})
afterEach(cleanup)

const draw = (tag: Record<string, unknown>) => render(
  <MemoryRouter>
    <PageHeader resourcesRefs={{ items: [] }} uid='ph' widgetData={resolveMessageKeys({ allowedResources: [], items: [], tags: [tag], title: 'Compositions' }) as unknown as PageHeaderWidgetData} />
  </MemoryRouter>,
)
const pill = (container: HTMLElement) => container.querySelector('.ant-tag') as HTMLElement

describe('a PageHeader tag', () => {
  it('writes a literal token as the time', () => {
    const { container } = draw({ color: 'red', label: 'Test expired on {date:2026-12-12}' })
    expect(pill(container).textContent).not.toContain('{date:')
    expect(pill(container).textContent).toContain('Test expired on')
    expect(pill(container).querySelector('time')).toBeTruthy()
  })

  it('writes the token of a catalog message\'s parameter as the time', () => {
    const { container } = draw({ color: 'red', label: 'literal', labelKey: 'test.pill.expired', labelParams: { when: '{date:2026-12-12}' } })
    expect(pill(container).textContent).toContain('Test expired on')
    expect(pill(container).querySelector('time')).toBeTruthy()
  })

  it('CONTROL: a tag with no token is its text', () => {
    const { container } = draw({ color: 'green', label: 'Ready' })
    expect(pill(container).textContent).toContain('Ready')
    expect(pill(container).querySelector('time')).toBeNull()
  })
})
