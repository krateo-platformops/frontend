// @vitest-environment jsdom
/**
 * `itemTemplate.highlightTerm`: each case-insensitive occurrence of the term in a row's title and subtitle is drawn in a
 * `<mark>`; the term is a plain string (no pattern, no markup); text with no match, and a template without the term, render as before.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
library.add(fas)
vi.mock('react-router', async (importOriginal) => ({ ...(await importOriginal<typeof ReactRouter>()), useNavigate: () => vi.fn() }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

import { setLocale } from '../../i18n'

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

afterEach(() => { cleanup() })

const renderList = (itemTemplate: ItemTemplate, items: unknown[]) => render(
  <MemoryRouter>
    <App>
      <ListView itemTemplate={itemTemplate} items={items} rowKey='feed' />
    </App>
  </MemoryRouter>,
)

const marks = (container: HTMLElement) => [...container.querySelectorAll('mark')].map((mark) => mark.textContent)

describe('ListView highlightTerm', () => {
  const rows = [{ name: 'Payments API', note: 'handles payments for the API', q: 'api' }]
  const template: ItemTemplate = { highlightSlots: ['primaryText', 'subPrimaryText'], highlightTerm: '{q}', primaryText: '{name}', subPrimaryText: '{note}' }

  it('marks the term in the title and in the subtitle, keeping the case of the text', () => {
    const { container } = renderList(template, rows)
    expect(marks(container)).toEqual(['API', 'API'])
    expect(container.textContent).toContain('Payments API')
    expect(container.textContent).toContain('handles payments for the API')
  })

  it('by default only the primary text is marked, not the other slots', () => {
    const { container } = renderList({ highlightTerm: 'comp', primaryText: '{name}', secondaryText: '{kind}' }, [{ kind: 'Composition', name: 'my-comp' }])
    expect(marks(container)).toEqual(['comp'])
    expect(container.textContent).toContain('Composition')
  })

  it('marks every occurrence in a slot', () => {
    const { container } = renderList({ highlightTerm: 'pay', primaryText: '{name}' }, [{ name: 'Pay and PAY again, repay' }])
    expect(marks(container)).toEqual(['Pay', 'PAY', 'pay'])
  })

  it('a term with pattern characters matches only itself', () => {
    const { container } = renderList({ highlightTerm: '.*', primaryText: '{name}' }, [{ name: 'a.*b and axxb' }])
    expect(marks(container)).toEqual(['.*'])
    cleanup()
    const parens = renderList({ highlightTerm: '(', primaryText: '{name}' }, [{ name: 'f(x) = 1' }])
    expect(marks(parens.container)).toEqual(['('])
  })

  it('text from the data is never read as markup', () => {
    const { container } = renderList({ highlightTerm: 'b', primaryText: '{name}' }, [{ name: '<b>bold</b>' }])
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('<b>bold</b>')
    expect(marks(container)).toEqual(['b', 'b', 'b'])
  })

  it('Unicode: letters with longer lower cases and characters outside the BMP keep their offsets', () => {
    const { container } = renderList({ highlightTerm: 'x', primaryText: '{name}' }, [{ name: 'İstanbul X 𝒳 x' }])
    expect(marks(container)).toEqual(['X', 'x'])
    expect(container.textContent).toContain('İstanbul X 𝒳 x')
  })

  it('no match, a blank term, or no term at all: the text as it was', () => {
    expect(marks(renderList(template, [{ ...rows[0], q: 'zzz' }]).container)).toEqual([])
    cleanup()
    expect(marks(renderList(template, [{ ...rows[0], q: '  ' }]).container)).toEqual([])
    cleanup()
    const plain = renderList({ primaryText: '{name}', subPrimaryText: '{note}' }, rows)
    expect(marks(plain.container)).toEqual([])
    expect(screen.getByText('Payments API')).toBeTruthy()
  })

  it('works the same in Italian', async () => {
    await setLocale('it')
    const { container } = renderList({ highlightTerm: 'città', primaryText: '{name}' }, [{ name: 'Mappa della Città' }])
    expect(marks(container)).toEqual(['Città'])
    await setLocale('en')
  })
})
