// @vitest-environment jsdom
/**
 * `itemTemplate.subSecondaryPlacement` and `itemTemplate.reserveActionSlot` on a default row, and `cardCtaKeyField` on a card.
 * Unset, every one draws what it drew before.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../../i18n'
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
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const actions = { rest: [{ id: 'discard', resourceRefId: 'ref', type: 'rest' }] } as unknown as WidgetActions
const items = [
  { canDiscard: 'true', name: 'first', when: 'today' },
  { name: 'second', when: 'yesterday' },
]
const template: ItemTemplate = {
  primaryText: '{name}',
  rowActions: [{ actionId: 'discard', label: 'Discard now', visibleWhenKey: 'canDiscard' }],
  rowActionsDisplay: 'buttons',
  subPrimaryText: 'detail',
  subSecondaryText: '{when}',
}

const draw = (extra: Partial<ItemTemplate>, rows: unknown[] = items) => render(
  <MemoryRouter><App><ListView actions={actions} itemTemplate={{ ...template, ...extra }} items={rows} rowKey='row-fields' /></App></MemoryRouter>,
).container

const rowsOf = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.ant-list-item')]

describe('subSecondaryPlacement', () => {
  afterEach(cleanup)

  it('unset and right: the line is at the end of the row, in the extra block', () => {
    [{}, { subSecondaryPlacement: 'right' as const }].forEach((extra) => {
      const [first] = rowsOf(draw(extra))
      expect(first.querySelector('[class*="extra"]')?.textContent).toContain('today')
      expect(first.querySelector('[class*="metaDescription"]')?.textContent).not.toContain('today')
      cleanup()
    })
  })

  it('left: the line is under subPrimaryText, in the text block, and not at the end', () => {
    const [first] = rowsOf(draw({ subSecondaryPlacement: 'left' }))
    expect(first.querySelector('[class*="metaDescription"]')?.textContent).toBe('detailtoday')
    expect(first.querySelector('[class*="extra"]')).toBeNull()
  })
})

describe('reserveActionSlot', () => {
  afterEach(cleanup)

  it('unset: a row with no actions has no action slot', () => {
    const [, second] = rowsOf(draw({}))
    expect(second.querySelector('.ant-list-item-action')).toBeNull()
  })

  it('true: a row with no actions keeps the widest set\'s room, hidden from the person and from assistive tools', () => {
    const [first, second] = rowsOf(draw({ reserveActionSlot: true }))
    const ghost = second.querySelector('.ant-list-item-action [aria-hidden="true"]') as HTMLElement
    expect(ghost.textContent).toBe('Discard now')
    expect(ghost.hasAttribute('inert')).toBe(true)
    expect(first.querySelectorAll('.ant-list-item-action [aria-hidden="true"]')).toHaveLength(0)
  })

  it('true: nothing is reserved where no row has an action', () => {
    const [first] = rowsOf(draw({ reserveActionSlot: true }, [{ name: 'a', when: 'x' }]))
    expect(first.querySelector('.ant-list-item-action')).toBeNull()
  })
})

describe('cardCtaKeyField', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.cta.onboard': 'Onboard' })
    i18n.addResources('it', 'translation', { 'test.cta.onboard': 'Avvia' })
    await setLocale('en')
  })
  afterEach(cleanup)

  const cards = (lang: string) => {
    void lang
    return render(
      <MemoryRouter><App>
        <ListView
          itemTemplate={{ cardCta: 'Open', cardCtaKeyField: 'cta', navigateTo: '/x', primaryText: '{name}', rowVariant: 'card' }}
          items={[{ cta: 'test.cta.onboard', name: 'a' }, { name: 'b' }]}
          rowKey='cta'
        />
      </App></MemoryRouter>,
    ).container
  }

  it('shows the item\'s message in the viewer\'s language; the template text where the item has no key', async () => {
    expect(cards('en').textContent).toContain('Onboard')
    expect(cards('en').textContent).toContain('Open')
    cleanup()
    await setLocale('it')
    const text = cards('it').textContent ?? ''
    expect(text).toContain('Avvia')
    expect(text).toContain('Open')
  })
})

describe('extraTag on a card', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.pill.na': 'Kind check n/a' })
    i18n.addResources('it', 'translation', { 'test.pill.na': 'Verifica del tipo n/d' })
    await setLocale('en')
  })
  afterEach(cleanup)

  const draw = (extraTag?: NonNullable<ItemTemplate['extraTag']>) => render(
    <MemoryRouter><App>
      <ListView
        itemTemplate={{ extraTag, primaryText: '{name}', rowVariant: 'card', secondaryText: 'Waiting' }}
        items={[{ key: 'test.pill.na', name: 'a', pill: 'From data' }, { name: 'b' }]}
        rowKey='pill'
      />
    </App></MemoryRouter>,
  ).container
  const pills = (container: HTMLElement) => [...container.querySelectorAll('.ant-list-item')].map((card) => [...card.querySelectorAll('.ant-tag')].map((tag) => tag.textContent))

  it('unset: one pill, as before', () => {
    expect(pills(draw())).toEqual([['Waiting'], ['Waiting']])
  })

  it('draws the pill beside the state tag, only where its text resolves', () => {
    expect(pills(draw({ text: '{pill}' }))).toEqual([['Waiting', 'From data'], ['Waiting']])
  })

  it('reads the item\'s catalog key in the viewer\'s language; the text is the fallback', async () => {
    expect(pills(draw({ text: '{pill}', textKeyField: 'key' }))).toEqual([['Waiting', 'Kind check n/a'], ['Waiting']])
    cleanup()
    await setLocale('it')
    expect(pills(draw({ text: '{pill}', textKeyField: 'key' }))[0]).toEqual(['Waiting', 'Verifica del tipo n/d'])
  })
})
