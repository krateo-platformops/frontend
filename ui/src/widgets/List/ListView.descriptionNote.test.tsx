// @vitest-environment jsdom
/**
 * A card's optional second line under its description (`descriptionNote`): what a tile creates, under its sentence.
 *
 *   - with a note: the card draws it in a line of its own, after the description;
 *   - without one (unset, or an item whose field is empty): the card is drawn exactly as before, with no extra element;
 *   - a long description keeps its two-line clamp and the note is NOT inside the clamped element, so the clamp can never hide it;
 *   - the note has its own catalog words (`descriptionNoteKeyField` / `descriptionNoteParamsField`), with the literal as the fallback.
 * jsdom does no layout: that the note stays visible beside a clamped description is the structure checked here (a sibling, not a child, of the clamped box).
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

const LONG = 'A managed PostgreSQL instance with a database, an application user, private networking, daily backups, point-in-time recovery, a read replica and a maintenance window you choose. '.repeat(3)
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

describe('a card second line under the description', () => {
  afterEach(() => { cleanup() })

  it('is drawn after the description, in a line of its own', () => {
    const card = draw({ ...base, descriptionNote: '{creates}' }, [{ creates: 'Creates SQLInstance + 9 more kinds', name: 'db', sentence: 'A managed PostgreSQL instance.' }])
    const note = card.querySelector('[class*="cardDescNote"]')
    const desc = card.querySelector('[class*="cardDesc_"], [class*="cardDesc"]:not([class*="cardDescNote"]):not([class*="cardDescGroup"])')
    expect(note?.textContent).toBe('Creates SQLInstance + 9 more kinds')
    expect(desc?.textContent).toBe('A managed PostgreSQL instance.')
    expect(desc?.compareDocumentPosition(note as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('CONTROL: with no note named, or an empty field, the card is exactly as before (no group, no note)', () => {
    const item = { creates: '', name: 'db', sentence: 'A managed PostgreSQL instance.' }
    const without = draw(base, [item])
    expect(without.querySelector('[class*="cardDescGroup"]')).toBeNull()
    expect(without.querySelector('[class*="cardDescNote"]')).toBeNull()
    const html = without.innerHTML
    cleanup()
    const emptyField = draw({ ...base, descriptionNote: '{creates}' }, [item])
    expect(emptyField.innerHTML).toBe(html)
  })

  it('a long description keeps its clamp and the note is outside the clamped box, so it stays whole', () => {
    const card = draw({ ...base, descriptionNote: '{creates}' }, [{ creates: 'Creates SQLInstance + 9 more kinds', name: 'db', sentence: LONG }])
    const clamped = Array.from(card.querySelectorAll('[class*="cardDesc"]')).find((el) => !/cardDescNote|cardDescGroup/.test(el.className)) as HTMLElement
    const note = card.querySelector('[class*="cardDescNote"]') as HTMLElement
    expect(clamped.textContent?.startsWith('A managed PostgreSQL instance')).toBe(true)
    expect(clamped.contains(note)).toBe(false)
    expect(note.parentElement).toBe(clamped.parentElement)
  })

  it('has its own catalog words, with the literal as the fallback when the catalog has no entry', () => {
    const card = draw({ ...base, descriptionNote: '{creates}', descriptionNoteKeyField: 'creates_key', descriptionNoteParamsField: 'creates_params' },
      [{ creates: 'Creates SQLInstance', creates_key: 'app.no.such.key', creates_params: { kind: 'SQLInstance' }, name: 'db', sentence: 'x' }])
    expect(card.querySelector('[class*="cardDescNote"]')?.textContent).toBe('Creates SQLInstance')
  })

  it('is only for the card variant: a default row draws no note', () => {
    const card = draw({ description: '{sentence}', descriptionNote: '{creates}', primaryText: '{name}' }, [{ creates: 'Creates X', name: 'db', sentence: 'x' }])
    expect(card.textContent).not.toContain('Creates X')
  })
})
