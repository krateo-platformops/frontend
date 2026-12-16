// @vitest-environment jsdom
/**
 * An item's `lines`, `foldAfter` and `note`: a real list of lines, folded past `foldAfter` behind a text
 * link, in both variants; plain text throughout (no HTML, no time tokens); and an item without any of
 * the three renders exactly what it rendered before.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions, { type DescriptionsWidgetData } from './Descriptions'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

type Items = DescriptionsWidgetData['items']

const view = (items: Items, variant?: 'form') => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='d1' widgetData={{ items, ...(variant ? { variant } : {}) }} />
  </MemoryRouter>,
)

type Lines = NonNullable<Items[number]['lines']>

// `lines` has minItems 1, which the generated type states as a non-empty tuple.
const lines = (count: number): Lines => [{ text: 'meter-1' }, ...Array.from({ length: count - 1 }, (_, index) => ({ text: `meter-${index + 2}` }))]

describe.each([['default', undefined], ['form', 'form']] as const)('Descriptions lines, %s variant', (_name, variant) => {
  it('renders one list item per line, in a real list', () => {
    view([{ label: 'Usage', lines: lines(3) }], variant)
    const list = screen.getByRole('list')
    expect(list.tagName).toBe('UL')
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['meter-1', 'meter-2', 'meter-3'])
  })

  it('a line note is secondary text under its line, which it describes', () => {
    view([{ label: 'Usage', lines: [{ note: 'per second', text: 'requests' }, { text: 'bytes' }] }], variant)
    const [first, second] = screen.getAllByRole('listitem')
    const note = within(first).getByText('per second')
    expect(note.className).toContain('ant-typography-secondary')
    expect(first.getAttribute('aria-describedby')).toBe(note.id)
    expect(note.id).not.toBe('')
    expect(second.getAttribute('aria-describedby')).toBeNull()
  })

  it('an item note shows under the whole value', () => {
    view([{ label: 'Usage', lines: lines(2), note: 'Approving covers all of these' }], variant)
    const note = screen.getByText('Approving covers all of these')
    expect(note.className).toContain('ant-typography-secondary')
    expect(screen.getByRole('list').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('an item note also shows under a plain value', () => {
    view([{ label: 'Metering', note: 'Set by the blueprint', value: 'Self-reported' }], variant)
    expect(screen.getByText('Self-reported')).toBeTruthy()
    expect(screen.getByText('Set by the blueprint')).toBeTruthy()
  })

  it('exactly foldAfter lines: all shown, no toggle', () => {
    view([{ foldAfter: 5, label: 'Usage', lines: lines(5) }], variant)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('foldAfter + 1 lines: the first foldAfter, and a toggle reading "and 1 more"', () => {
    view([{ foldAfter: 5, label: 'Usage', lines: lines(6) }], variant)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    const toggle = screen.getByRole('button', { name: 'and 1 more' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('meter-6')).toBeNull()
  })

  it('without foldAfter every line shows and there is no toggle', () => {
    view([{ label: 'Usage', lines: lines(30) }], variant)
    expect(screen.getAllByRole('listitem')).toHaveLength(30)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('the toggle opens the rest in place and then reads "Show fewer"', async () => {
    view([{ foldAfter: 2, label: 'Usage', lines: lines(5) }], variant)
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: 'and 3 more' })
    await user.click(toggle)
    expect(toggle.textContent).toBe('Show fewer')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['meter-1', 'meter-2', 'meter-3', 'meter-4', 'meter-5'])
    const extra = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(extra?.tagName).toBe('UL')
    expect(within(extra as HTMLElement).getAllByRole('listitem')).toHaveLength(3)

    await user.click(toggle)
    expect(toggle.textContent).toBe('and 3 more')
    expect(screen.queryByText('meter-3')).toBeNull()
  })

  it('the folded notes are mounted only when open', async () => {
    view([{ foldAfter: 1, label: 'Usage', lines: [{ text: 'a' }, { note: 'hidden note', text: 'b' }] }], variant)
    expect(screen.queryByText('hidden note')).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'and 1 more' }))
    expect(screen.getByText('hidden note')).toBeTruthy()
  })

  it('braces, tags and time tokens in the text and the notes are shown as written', () => {
    const text = '{requests}/s <b>bold</b> **x** {moment:2026-12-05T09:12:00Z}'
    view([{ label: 'Usage', lines: [{ note: '{moment:2026-12-05T09:12:00Z} <i>n</i>', text }], note: '{ago:now}' }], variant)
    const item = screen.getByRole('listitem')
    expect(item.textContent).toBe(`${text}{moment:2026-12-05T09:12:00Z} <i>n</i>`)
    expect(item.querySelector('b, i')).toBeNull()
    expect(screen.getByText('{ago:now}')).toBeTruthy()
  })

  it('a unit like {requests}/s renders literally', () => {
    view([{ label: 'Usage', lines: [{ text: 'api.requests · {requests}/s' }] }], variant)
    expect(screen.getByText('api.requests · {requests}/s')).toBeTruthy()
  })

  it('lines replace value when both are given', () => {
    view([{ label: 'Usage', lines: [{ text: 'from lines' }], value: 'from value' }], variant)
    expect(screen.getByText('from lines')).toBeTruthy()
    expect(screen.queryByText('from value')).toBeNull()
  })

  it('an item with a value and no lines still shows its value', () => {
    view([{ label: 'Version', value: '1.4.2' }], variant)
    expect(screen.getByText('1.4.2')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })
})

describe('Descriptions lines, antd variant', () => {
  // antd lays a cell's children out in a row: a list, its toggle and a note have to be ONE child to stack.
  it('the list, its toggle and the note are one block inside the cell', () => {
    const { container } = view([{ foldAfter: 1, label: 'Usage', lines: lines(3), note: 'n' }])
    const cell = container.querySelector('.ant-descriptions-item-content')
    expect(cell?.children).toHaveLength(1)
    expect(cell?.firstElementChild?.tagName).toBe('DIV')
  })
})

describe('Descriptions lines, form variant', () => {
  it('the line text sits in the field value, whose style is the mono one', () => {
    view([{ label: 'Usage', lines: lines(1) }], 'form')
    const value = screen.getByRole('listitem').closest('[class*="fieldValue"]')
    expect(value).not.toBeNull()
  })
})

describe('items without lines, foldAfter or note render as before', () => {
  const items: Items = [
    { label: 'Name', value: 'owner' },
    { href: '/blueprints/krateo-system/owner', label: 'Inputs', value: 'Defined by blueprint krateo-system/owner' },
    { label: 'Empty', value: '' },
    { label: 'Wide', span: 2, value: 'x' },
  ]

  // The expected markup is what the widget rendered before `lines` existed (rendered from main, then pinned).
  // The hashes in class names (antd's theme hash, the CSS module's) change with a dependency or a file, not with the markup.
  const markup = (container: HTMLElement) => container.innerHTML
    .replace(/css-dev-only-do-not-override-\w+/g, 'css-hash')
    .replace(/_(\w+)_[0-9a-f]{6}\b/g, '_$1')

  it('the antd variant', () => {
    const { container } = view(items)
    expect(markup(container)).toMatchInlineSnapshot(`"<div><div class="ant-descriptions css-hash css-var-root"><div class="ant-descriptions-view"><table><tbody><tr class="ant-descriptions-row"><td class="ant-descriptions-item" colspan="1"><div class="ant-descriptions-item-container"><span class="ant-descriptions-item-label">Name</span><span class="ant-descriptions-item-content">owner</span></div></td><td class="ant-descriptions-item" colspan="1"><div class="ant-descriptions-item-container"><span class="ant-descriptions-item-label">Inputs</span><span class="ant-descriptions-item-content"><a href="/blueprints/krateo-system/owner" data-discover="true">Defined by blueprint krateo-system/owner</a></span></div></td><td class="ant-descriptions-item" colspan="1"><div class="ant-descriptions-item-container"><span class="ant-descriptions-item-label">Empty</span></div></td></tr><tr class="ant-descriptions-row"><td class="ant-descriptions-item" colspan="3"><div class="ant-descriptions-item-container"><span class="ant-descriptions-item-label">Wide</span><span class="ant-descriptions-item-content">x</span></div></td></tr></tbody></table></div></div></div>"`)
  })

  it('the form variant', () => {
    const { container } = view(items.map((item, index) => (index === 3 ? { ...item, section: 'Spec' } : item)), 'form')
    expect(markup(container)).toMatchInlineSnapshot(`"<div class="_formView"><section class="_section"><div class="_field"><span class="_fieldLabel">Name</span><span class="_fieldValue">owner</span></div><div class="_field"><span class="_fieldLabel">Inputs</span><span class="_fieldValue"><a href="/blueprints/krateo-system/owner" data-discover="true">Defined by blueprint krateo-system/owner</a></span></div><div class="_field"><span class="_fieldLabel">Empty</span><span class="_fieldValue">—</span></div></section><section class="_section"><div class="_sectionTitle">Spec</div><div class="_field"><span class="_fieldLabel">Wide</span><span class="_fieldValue">x</span></div></section></div>"`)
  })
})
