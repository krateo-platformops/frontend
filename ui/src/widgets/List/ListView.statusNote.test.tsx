// @vitest-environment jsdom
/**
 * A card's optional status line between its description and its note (`statusNote`): why a card is gray or red.
 *
 *   - with one: drawn after the description and before the note, in a block of its own;
 *   - without one (unset, or an item whose field is empty): the card is drawn exactly as before, with no extra element;
 *   - it is not inside the clamped description, so the clamp never hides it;
 *   - it has its own catalog words (`statusNoteKeyField` / `statusNoteParamsField`), the literal as the fallback, and a time token in
 *     its values resolves as in the description.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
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

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const base: ItemTemplate = { description: '{sentence}', icon: 'fa-cubes', primaryText: '{name}', rowVariant: 'card' }

const draw = (itemTemplate: ItemTemplate, items: Record<string, unknown>[]) => {
  const { container } = render(
    <MemoryRouter>
      <App>
        <ListView itemTemplate={itemTemplate} items={items} rowKey='name' />
      </App>
    </MemoryRouter>,
  )
  return container
}
const status = (card: HTMLElement) => card.querySelector('[class*="cardStatusNote"]')
const note = (card: HTMLElement) => card.querySelector('[class*="cardDescNote"]')
const desc = (card: HTMLElement) => Array.from(card.querySelectorAll('[class*="cardDesc"]')).find((el) => !/cardDescNote|cardDescGroup/.test(el.className))

describe('a card status line between the description and its note', () => {
  afterEach(() => { cleanup() })

  it('is drawn after the description and before the note, in a block of its own', () => {
    const card = draw({ ...base, descriptionNote: '{where}', statusNote: '{why}' }, [{ name: 'i', sentence: 'The cause.', where: 'Affected: app/prod', why: 'Alert still firing' }])
    expect(status(card)?.textContent).toBe('Alert still firing')
    expect(desc(card)?.compareDocumentPosition(status(card) as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(status(card)?.compareDocumentPosition(note(card) as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('is drawn without a note too, after the description', () => {
    const card = draw({ ...base, statusNote: '{why}' }, [{ name: 'i', sentence: 'The cause.', why: 'Alert still firing' }])
    expect(status(card)?.textContent).toBe('Alert still firing')
    expect(desc(card)?.textContent).toBe('The cause.')
    expect(desc(card)?.compareDocumentPosition(status(card) as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('CONTROL: with none named, or an empty field, the card is exactly as before (no group, no status line)', () => {
    const item = { name: 'i', sentence: 'The cause.', why: '' }
    const without = draw(base, [item])
    expect(status(without)).toBeNull()
    expect(without.querySelector('[class*="cardDescGroup"]')).toBeNull()
    const html = without.innerHTML
    cleanup()
    expect(draw({ ...base, statusNote: '{why}' }, [item]).innerHTML).toBe(html)
  })

  it('is not inside the clamped description, so a long cause never hides it', () => {
    const card = draw({ ...base, statusNote: '{why}' }, [{ name: 'i', sentence: 'A very long cause. '.repeat(30), why: 'Alert still firing' }])
    expect(desc(card)?.contains(status(card) as Node)).toBe(false)
    expect(status(card)?.parentElement).toBe(desc(card)?.parentElement)
  })

  it('has its own catalog words, with the literal as the fallback when the catalog has no entry', () => {
    const card = draw({ ...base, statusNote: '{why}', statusNoteKeyField: 'why_key', statusNoteParamsField: 'why_params' },
      [{ name: 'i', sentence: 'x', why: 'Alert still firing', why_key: 'app.no.such.key', why_params: { n: 1 } }])
    expect(status(card)?.textContent).toBe('Alert still firing')
  })

  it('a time token in the line resolves as in the description', () => {
    const card = draw({ ...base, statusNote: '{why}' }, [{ name: 'i', sentence: 'x', why: `Back to OK {ago:${new Date(Date.now() - 5 * 3_600_000).toISOString()}}` }])
    expect(status(card)?.textContent).toMatch(/^Back to OK .*5/)
    expect(status(card)?.textContent).not.toContain('{ago')
  })

  it('is only for the card variant: a default row draws no status line', () => {
    const card = draw({ description: '{sentence}', primaryText: '{name}', statusNote: '{why}' }, [{ name: 'i', sentence: 'x', why: 'Alert still firing' }])
    expect(card.textContent).not.toContain('Alert still firing')
  })
})
