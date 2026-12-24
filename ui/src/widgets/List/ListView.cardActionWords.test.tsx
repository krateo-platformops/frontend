// @vitest-environment jsdom
/**
 * The words of a card's footer button, per row, in the viewer's language (`rowActions[].labelKeyField` + `labelParamsField`, the pair `cardCtaKeyField` /
 * `cardCtaParamsField` already are for the cue): the row names the catalog key and its values, so one template says "Open {name}" / "Apri {name}" for every
 * row. The row's own key wins over `label`; a row without one shows `label` as before; a label that resolves empty leaves that row without the button.
 * And the button's words never make it wider than its card: the words sit in their own element (cut by CSS), the full words are the button's `title`.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n/i18n'
import { setLocale } from '../../i18n/locale'
import type { WidgetActions } from '../../types/Widget'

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

const actions = { navigate: [{ id: 'open', path: '/open', type: 'navigate' }] } as unknown as WidgetActions

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.card.open-named': 'Open {name}' }, true, true)
  i18n.addResourceBundle('it', 'translation', { 'test.card.open-named': 'Apri {name}' }, true, true)
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const template = (rowAction: Record<string, unknown>): ItemTemplate => ({
  primaryText: '{name}',
  rowActions: [{ actionId: 'open', label: 'Open', ...rowAction }],
  rowVariant: 'card',
} as unknown as ItemTemplate)

const draw = (itemTemplate: ItemTemplate, items: Record<string, unknown>[]) => render(
  <MemoryRouter>
    <App>
      <ListView actions={actions} itemTemplate={itemTemplate} items={items} rowKey='name' />
    </App>
  </MemoryRouter>,
)

const keyed = { labelKeyField: 'openKey', labelParamsField: 'openParams' }
const row = { name: 'payments', openKey: 'test.card.open-named', openParams: { name: 'payments' } }

describe('a card action whose words come from the row', () => {
  it('shows the row\'s message in the viewer\'s language, EN then IT', async () => {
    draw(template(keyed), [row])
    expect(screen.getByRole('button', { name: /Open payments/ })).toBeTruthy()
    cleanup()
    await setLocale('it')
    draw(template(keyed), [row])
    expect(screen.getByRole('button', { name: /Apri payments/ })).toBeTruthy()
  })

  it('reads the values from JSON text, as a Table cell holds them', () => {
    draw(template(keyed), [{ ...row, openParams: '{"name":"billing"}' }])
    expect(screen.getByRole('button', { name: /Open billing/ })).toBeTruthy()
  })

  it('a row without the key shows `label`, as before', () => {
    draw(template(keyed), [{ name: 'plain' }])
    expect(screen.getByRole('button', { name: /^Open$/ })).toBeTruthy()
  })

  it('the row\'s own key wins over `label`', () => {
    draw(template({ ...keyed, label: 'Static words' }), [row])
    expect(screen.queryByText('Static words')).toBeNull()
    expect(screen.getByRole('button', { name: /Open payments/ })).toBeTruthy()
  })

  it('a label that resolves empty (no key, nothing to fill) leaves that row without the button', () => {
    draw(template({ ...keyed, label: '{verb}' }), [{ name: 'quiet' }])
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('visibleWhenKey keeps working beside the key field', () => {
    draw(template({ ...keyed, visibleWhenKey: 'canOpen' }), [{ ...row, canOpen: 'false' }])
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

describe('the button\'s words', () => {
  const LONG = 'Open billing-reconciliation-and-settlement-platform-eu-west-production'

  it('sit in their own element and the full words are the button\'s title', () => {
    draw(template({ label: LONG }), [{ name: 'one' }])
    const button = screen.getByRole('button', { name: new RegExp(LONG) })
    expect(button.getAttribute('title')).toBe(LONG)
    const words = [...button.querySelectorAll('span')].find((node) => node.textContent === LONG)
    expect(words).toBeTruthy()
    expect(words?.closest('.ant-btn-icon')).toBeNull()
  })

  it('a keyed label is the title too', () => {
    draw(template(keyed), [row])
    expect(screen.getByRole('button', { name: /Open payments/ }).getAttribute('title')).toBe('Open payments')
  })
})
