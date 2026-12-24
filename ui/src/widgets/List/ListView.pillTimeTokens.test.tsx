// @vitest-environment jsdom
/**
 * A time token in a pill of a List (`{date:2026-12-12}`, `{ago:…}`, components/TimeText/withTimeTokens) is written as the time, never shown as the braces:
 * the card's and the row's second pill (`extraTag`), literal or by catalog key with the token as a parameter, and the plain text in the pill's title.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { i18n } from '../../i18n/i18n'

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.pill.expired': 'Test expired on {when}' }, true, true)
})
afterEach(cleanup)

const draw = (itemTemplate: ItemTemplate, items: Record<string, unknown>[]) => render(
  <MemoryRouter><App><ListView itemTemplate={itemTemplate} items={items} rowKey='name' /></App></MemoryRouter>,
)
const TOKEN = '{date:2026-12-12}'
const pillOf = (container: HTMLElement) => container.querySelector('.ant-tag [class*="clipped"]') as HTMLElement

describe.each([['card', 'card'], ['row', undefined]] as const)('the %s\'s extraTag pill', (_name, variant) => {
  const template = (extraTag: Record<string, unknown>) => ({ extraTag, primaryText: '{name}', rowVariant: variant } as unknown as ItemTemplate)

  it('writes a literal token as the time, with the full text as the title', () => {
    const { container } = draw(template({ text: '{tag}' }), [{ name: 'a', tag: `Expired on ${TOKEN}` }])
    const pill = pillOf(container)
    expect(pill.textContent).not.toContain('{date:')
    expect(pill.querySelector('time')).toBeTruthy()
    expect(pill.getAttribute('title')).not.toContain('{')
    expect(pill.getAttribute('title')).toContain('Expired on')
  })

  it('writes the token of a catalog message\'s parameter as the time too', () => {
    const { container } = draw(template({ text: 'literal', textKeyField: 'k', textParamsField: 'p' }), [{ k: 'test.pill.expired', name: 'a', p: { when: TOKEN } }])
    const pill = pillOf(container)
    expect(pill.textContent).toContain('Test expired on')
    expect(pill.textContent).not.toContain('{date:')
    expect(pill.querySelector('time')).toBeTruthy()
  })

  it('CONTROL: a pill with no token is the text it was', () => {
    const { container } = draw(template({ text: 'Expired' }), [{ name: 'a' }])
    expect(pillOf(container).textContent).toBe('Expired')
    expect(pillOf(container).querySelector('time')).toBeNull()
  })
})

describe('the secondary-text pill', () => {
  it('has the plain text, not the braces, as its title', () => {
    const { container } = draw({ primaryText: '{name}', rowVariant: 'card', secondaryText: '{until}' } as unknown as ItemTemplate, [{ name: 'a', until: `Until ${TOKEN}` }])
    const pill = pillOf(container)
    expect(pill.querySelector('time')).toBeTruthy()
    expect(pill.getAttribute('title')).not.toContain('{')
  })
})
