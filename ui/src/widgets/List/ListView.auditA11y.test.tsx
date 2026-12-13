// @vitest-environment jsdom
/**
 * The design-system audit's findings on Listy (axe, 1440 and 390, light and dark):
 *
 *  - a bar row is a progressbar and has a name (`aria-progressbar-name`);
 *  - a row's name is not a heading (`heading-order`: every row's `<h4>` under no `<h3>`);
 *  - a card with action buttons is not itself a control (`nested-interactive`);
 *  - a tag is the same AA-pinned pill as Table's and StatusPill's (`color-contrast`), and a chip's
 *    count is not faded (`color-contrast`);
 *  - a tag, a badge and a bar label end in an ellipsis with the whole text as their title, and the
 *    bar keeps a track of its own beside a long label.
 *
 * jsdom does no layout and applies no CSS module, so the rules are read from the stylesheet.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { act, cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { Profiler } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

const matchMediaStub = (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
})
vi.stubGlobal('matchMedia', matchMediaStub)
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { TAG_TINT_SHARE } from '../../theme/palette'

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector: string) => sheet.match(new RegExp(`(?:^|\\n)${selector.replace(/[.\\[\]()]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

const renderList = (itemTemplate: ItemTemplate, items: unknown[]) => render(
  <MemoryRouter><App><ListView itemTemplate={itemTemplate} items={items} rowKey='audit' /></App></MemoryRouter>,
)

afterEach(() => { cleanup() })

describe('Listy bar rows', () => {
  const template: ItemTemplate = { bar: { color: { value: 'green' }, label: '{label}', percent: '{percent}' }, primaryText: '{name}' }

  it('names the progressbar with its row and its value', () => {
    const { container } = renderList(template, [{ label: '3 of 4', name: 'Deployments', percent: 75 }])
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Deployments: 3 of 4')
  })

  it('names a bar with no words by its percent', () => {
    const { container } = renderList({ bar: { color: { value: 'green' }, percent: '{percent}' } }, [{ percent: 40 }])
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toBe('40%')
  })

  it('keeps a track of its own beside a long label, which ends in an ellipsis with its text as title', () => {
    const { container } = renderList(template, [{ label: '5 · 2 need attention', name: 'WebApp', percent: 50 }])
    expect(container.querySelector('[class*="barLabel"]')?.getAttribute('title')).toBe('5 · 2 need attention')
    expect(rule('.bar :global(.ant-progress)')).toMatch(/flex:\s*1 1 96px;/)
    expect(rule('.bar :global(.ant-progress)')).toMatch(/min-width:\s*96px;/)
    expect(rule('.bar')).toMatch(/flex-wrap:\s*wrap;/)
    const label = rule('.barLabel')
    expect(label).toMatch(/text-overflow:\s*ellipsis;/)
    expect(label).toMatch(/white-space:\s*nowrap;/)
  })
})

describe('Listy rows hold no heading', () => {
  it('a row\'s name is a label, not an <h4>', () => {
    const { container } = renderList({ primaryText: '{name}', subPrimaryText: '{ns}' }, [{ name: 'billing-db', ns: 'team-beta' }])
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull()
    expect(container.querySelector('li')?.textContent).toContain('billing-db')
    expect(container.querySelector('li')?.textContent).toContain('team-beta')
  })
})

describe('Listy card tile', () => {
  const template: ItemTemplate = {
    navigateTo: '/blueprints/{name}',
    primaryText: '{name}',
    rowActions: [{ actionId: 'create', label: 'Create' }],
    rowVariant: 'card',
    secondaryText: '{kind}',
    subPrimaryText: '{version}',
  }
  const items = [{ kind: 'Blueprint', name: 'web-app', version: '1.2.3' }]

  it('is a plain container with a title link, so its buttons are not inside a control', () => {
    const { container } = renderList(template, items)
    const card = container.querySelector('.ant-card') as HTMLElement
    expect(card.getAttribute('role')).toBeNull()
    expect(card.getAttribute('tabindex')).toBeNull()
    const links = card.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0].textContent).toBe('web-app')
    // No interactive element holds another one.
    expect(card.querySelectorAll('a button, button a, [role="button"] button')).toHaveLength(0)
  })

  it('draws its tag as getTagStyle does, and clips tag and badge text to a title', () => {
    const { container } = renderList({ ...template, color: { value: 'pink' } }, [{ ...items[0], kind: 'A category name that is long' }])
    const tag = container.querySelector('.ant-tag') as HTMLElement
    // getTagStyle's pill: ink on a TAG_TINT_SHARE tint with a 38% border (jsdom writes the hex as rgb()).
    expect(tag.style.color).not.toBe('')
    expect(tag.style.backgroundColor).toContain(`${TAG_TINT_SHARE}%`)
    expect(tag.style.borderColor).toContain('38%')
    expect(tag.querySelector('[class*="clipped"]')?.getAttribute('title')).toBe('A category name that is long')
    expect(container.querySelector('[class*="verBadge"] [class*="clipped"]')?.getAttribute('title')).toBe('1.2.3')
  })
})

describe('Listy chips and tags in the stylesheet', () => {
  it('a chip\'s count is not faded', () => {
    expect(rule('.chipCount')).not.toMatch(/opacity/)
  })

  it('the tag has a border from getTagStyle, not a tint of its own', () => {
    expect(rule('.tag')).not.toMatch(/border:\s*0/)
  })
})

describe('Listy rows that navigate without a title of their own', () => {
  it('a row with a destination and no primaryText is still a link, named by its next text', () => {
    const { container } = renderList({ navigateTo: '/x/{name}', subPrimaryText: '{ns}' }, [{ name: 'a', ns: 'team-beta' }])
    const link = container.querySelector('li a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/x/a')
    expect(link.getAttribute('aria-label')).toBe('team-beta')
    expect(link.className).toMatch(/rowCover/)
  })

  it('falls back to the item\'s name, then to its address', () => {
    const named = renderList({ navigateTo: '/x/{name}' }, [{ name: 'orders' }])
    expect(named.container.querySelector('li a')?.getAttribute('aria-label')).toBe('orders')
    cleanup()
    const bare = renderList({ navigateTo: '/x/y' }, [{ other: 1 }])
    expect(bare.container.querySelector('li a')?.getAttribute('aria-label')).toBe('/x/y')
  })

  it('a child-widget item with navigateTo is a plain <li> with a link, not a pointer-only click', () => {
    const { container } = render(
      <MemoryRouter><App>
        <ListView items={[{ name: 'Alerts', navigateTo: '/alerts' }]} renderChild={() => <button type='button'>Inner</button>} rowKey='child' />
      </App></MemoryRouter>,
    )
    const row = container.querySelector('li') as HTMLElement
    expect(row.getAttribute('role')).toBeNull()
    const link = row.querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/alerts')
    expect(link.getAttribute('aria-label')).toBe('Alerts')
    expect(row.querySelector('a button, button a')).toBeNull()
  })
})

describe('Listy tree row', () => {
  it('is its own flex row whether or not it has a state text (no antd child-count layout)', () => {
    const { container } = renderList({ primaryText: '{kind}', rowVariant: 'tree', secondaryText: '{state}', subPrimaryText: '{name}' }, [
      { kind: 'Deployment', name: 'orders-api', state: '' },
      { kind: 'Service', name: 'orders', state: 'Ready' },
    ])
    const rows = [...container.querySelectorAll('li')]
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.className).toMatch(/treeRow/)
      expect(row.className).not.toMatch(/no-flex/)
    }
    expect(rows[0].querySelector('[class*="treeState"]')).toBeNull()
    expect(rule('.treeRow')).toMatch(/display:\s*flex;/)
    expect(rule('.treeRow')).toMatch(/gap:\s*var\(--spacing-sm\);/)
    expect(rule('.treeRow')).not.toMatch(/!important/)
  })
})

describe('Listy bar rows stack when the bar\'s label does not fit beside the name', () => {
  it('a row with a bar wraps, its name may shrink to make room, and the bar takes the line it needs', () => {
    const { container } = renderList(
      { bar: { color: { value: 'green' }, label: '{label}', percent: '{percent}', variant: 'rail' }, primaryText: '{name}' },
      [{ label: 'Unhealthy · 66% match · 2/3 resources', name: 'orders-api', percent: 66 }],
    )
    expect(container.querySelector('li')?.className).toMatch(/barRow/)
    expect(rule('.barRow')).toMatch(/flex-wrap:\s*wrap;/)
    expect(rule('.barRow .meta')).toMatch(/flex:\s*1 1 96px;/)
    expect(rule('.bar')).toMatch(/flex:\s*1 1 auto;/)
    // The label reads left-aligned on the line it wraps to, not right-aligned in a ragged block.
    expect(rule('.barLabel')).not.toMatch(/text-align:\s*right/)
  })

  it('a row without a bar is not a wrapping row', () => {
    const { container } = renderList({ primaryText: '{name}' }, [{ name: 'a' }])
    expect(container.querySelector('li')?.className).not.toMatch(/barRow/)
  })
})

describe('Listy bar lists are laid out per list, not per row', () => {
  const template: ItemTemplate = { bar: { color: { value: 'green' }, label: '{label}', percent: '{percent}' }, primaryText: '{name}' }
  const rows = [
    { label: '5 · 2 need attention', name: 'WebApp', percent: 50 },
    { label: '2', name: 'StaticSite', percent: 20 },
  ]
  const listClass = (container: HTMLElement) => container.querySelector('.ant-list')?.className ?? ''

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.stubGlobal('matchMedia', matchMediaStub)
  })

  it('puts every bar row of a plain bar list on one grid: shared columns, the label column as wide as the longest label', () => {
    const { container } = renderList(template, rows)
    expect(listClass(container)).toMatch(/barGrid/)
    expect(listClass(container)).not.toMatch(/barStacked/)
    const grid = rule('.barGrid :global(.ant-list-items)')
    expect(grid).toMatch(/display:\s*grid;/)
    expect(grid).toMatch(/grid-template-columns:\s*fit-content\(45%\) minmax\(64px, 1fr\) max-content;/)
    expect(rule('.barGrid :global(.ant-list-item)')).toMatch(/grid-template-columns:\s*subgrid;/)
    expect(rule('.barGrid .bar')).toMatch(/display:\s*contents;/)
  })

  /** A ResizeObserver whose reported width the test moves, as a resize does; each move notifies the observers. */
  const observers = new Set<ResizeObserverCallback>()
  let width = 1000
  const resizeTo = (next: number) => {
    width = next
    act(() => {
      observers.forEach((callback) => { callback([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver) })
    })
  }
  const stubLayout = (labelWidth: number) => {
    observers.clear()
    width = 1000
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) { observers.add(callback) }
      disconnect() { /* nothing to release */ }
      observe() { observers.forEach((callback) => { callback([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver) }) }
      unobserve() { /* nothing to release */ }
    })
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function scrollWidth(this: HTMLElement) {
      return /barLabel/.test(this.className) ? labelWidth : 0
    })
  }

  it('stacks the WHOLE list when the track would fall under 64px with the name column at its 45% cap, every row, never some', () => {
    stubLayout(144)
    resizeTo(1000)
    const { container } = renderList(template, rows)
    // The name column is at most 45% of the list: 0.55 * width - 24 - 144 >= 64 from width 421.8.
    resizeTo(423)
    expect(listClass(container)).toMatch(/barGrid/)
    resizeTo(421)
    expect(listClass(container)).toMatch(/barStacked/)
    expect(listClass(container)).not.toMatch(/barGrid/)
    expect(rule('.barStacked .bar :global(.ant-progress)')).toMatch(/flex:\s*1 1 100%;/)
  })

  it('a resize back and forth across the threshold gives one layout per width, one render each way', () => {
    stubLayout(144)
    let commits = 0
    const { container } = render(
      <MemoryRouter><App>
        <Profiler id='bars' onRender={() => { commits += 1 }}>
          <ListView itemTemplate={template} items={rows} rowKey='audit' />
        </Profiler>
      </App></MemoryRouter>,
    )
    const layout = () => (/barStacked/.test(listClass(container)) ? 'stacked' : 'grid')
    const seen: string[] = []
    for (const next of [1000, 300, 1000, 300, 1000, 300]) {
      commits = 0
      resizeTo(next)
      seen.push(layout())
      expect(commits).toBeLessThanOrEqual(1)
    }
    expect(seen).toEqual(['grid', 'stacked', 'grid', 'stacked', 'grid', 'stacked'])
  })

  it('a list whose rows carry actions or right-hand text keeps the per-row wrapping', () => {
    const { container } = renderList({ ...template, secondaryText: '{label}' }, rows)
    expect(listClass(container)).not.toMatch(/barGrid|barStacked/)
    expect(container.querySelector('li')?.className).toMatch(/barRow/)
  })
})
