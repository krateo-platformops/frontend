// @vitest-environment jsdom
/**
 * `groupBy` (Listy.schema.json): the items stand in groups, each a section named by a heading that says
 * the group and counts its items, over a list of its own. The headings are real headings at the level
 * asked; the group of items with no value is last, headed "Other" unless `otherLabel` says otherwise;
 * each group pages on its own; the header heads the first group and the footer ends the last; a list
 * with no item has its one empty state, as without groups.
 */

import { cleanup, render, screen, within } from '@testing-library/react'
import { App } from 'antd'
import axe from 'axe-core'
import type { ReactElement } from 'react'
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

import { type GroupBy, GroupedListView } from './GroupedListView'

afterEach(() => {
  cleanup()
})

const items = [
  { name: 'orders-db', state: 'Ready' },
  { name: 'payments', state: 'Failed' },
  { name: 'search', state: 'Ready' },
  { name: 'legacy' },
]

const view = (groupBy: GroupBy, props: { footer?: string; header?: string; items?: unknown[]; pageSize?: number } = {}): ReactElement => (
  <MemoryRouter>
    <App>
      <GroupedListView
        footer={props.footer}
        groupBy={groupBy}
        header={props.header}
        itemTemplate={{ primaryText: '{name}' }}
        items={props.items ?? items}
        pagination={props.pageSize ? { pageSize: props.pageSize } : undefined}
        rowKey='grouped-test'
      />
    </App>
  </MemoryRouter>
)

const sectionNamed = (name: RegExp) => screen.getByRole('region', { name })
const rowTexts = (element: HTMLElement) => [...element.querySelectorAll('.ant-list-item')].map((row) => row.textContent)

describe('GroupedListView: a List in groups (`groupBy`)', () => {
  it('draws one section per group, named by a heading that says the value and counts its items', () => {
    render(view({ field: 'state' }))
    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings.map((heading) => heading.textContent)).toEqual(['Ready2', 'Failed1', 'Other1'])
    expect(rowTexts(sectionNamed(/^Ready/))).toEqual(['orders-db', 'search'])
    expect(rowTexts(sectionNamed(/^Failed/))).toEqual(['payments'])
    expect(rowTexts(sectionNamed(/^Other/))).toEqual(['legacy'])
  })

  it('follows `order`, takes the heading level asked, the words of `otherLabel`, and leaves the count out with `showCount: false`', () => {
    render(view({ field: 'state', headingLevel: 4, order: ['Failed'], otherLabel: 'No state', showCount: false }))
    expect(screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Failed', 'Ready', 'No state'])
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
  })

  it('names a group by the first item\'s `labelField`', () => {
    render(view({ field: 'state', labelField: 'label' }, { items: [{ label: 'Needs attention', name: 'payments', state: 'Failed' }] }))
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Needs attention1')
  })

  it('pages each group on its own', () => {
    const many = Array.from({ length: 7 }, (_, index) => ({ name: `r${index}`, state: index < 5 ? 'Ready' : 'Failed' }))
    const { container } = render(view({ field: 'state' }, { items: many, pageSize: 3 }))
    expect(rowTexts(sectionNamed(/^Ready/))).toEqual(['r0', 'r1', 'r2'])
    expect(within(sectionNamed(/^Ready/)).getByText('1–3 of 5')).toBeTruthy()
    expect(rowTexts(sectionNamed(/^Failed/))).toEqual(['r5', 'r6'])
    expect(container.querySelectorAll('.ant-pagination')).toHaveLength(1)
  })

  it('puts the header in the first group and the footer in the last', () => {
    render(view({ field: 'state' }, { footer: 'All databases', header: 'Databases' }))
    expect(within(sectionNamed(/^Ready/)).getByText('Databases')).toBeTruthy()
    expect(within(sectionNamed(/^Other/)).getByText('All databases')).toBeTruthy()
    expect(screen.getAllByText('Databases')).toHaveLength(1)
    expect(screen.getAllByText('All databases')).toHaveLength(1)
  })

  it('has no axe violations', async () => {
    const { container } = render(view({ field: 'state' }, { footer: 'All databases', header: 'Databases' }))
    // jsdom has no layout or paint, so axe cannot judge colour contrast here; the rest of its rules run.
    expect((await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([])
  })

  it('with no item, shows the list\'s one empty state and no heading', () => {
    const { container } = render(view({ field: 'state' }, { items: [] }))
    expect(screen.queryAllByRole('heading')).toHaveLength(0)
    expect(container.querySelectorAll('section')).toHaveLength(0)
    expect(container.textContent).not.toBe('')
  })
})
