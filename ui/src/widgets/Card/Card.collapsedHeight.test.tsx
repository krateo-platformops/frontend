// @vitest-environment jsdom
/**
 * `collapsedHeight`: the body cut to that height and fading out, with one button that opens it whole
 * and closes it again (the composition page's Topology: the graph peeks, one click shows it all).
 * A body no taller than the cut is drawn whole, with no fade and no button; a Card without the field
 * is unchanged (Card.frameUnchanged).
 *
 * jsdom does no layout, so the body's height is set on the element the Card measures.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('../../components/RefChild', () => ({ default: () => <span data-testid='item' /> }))

import Card from './Card'
import type { CardWidgetData } from './Card'

let bodyHeight = 0
const realScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')

afterEach(() => {
  cleanup()
  if (realScrollHeight) { Object.defineProperty(HTMLElement.prototype, 'scrollHeight', realScrollHeight) }
})

const renderCard = (data: Partial<CardWidgetData>, height: number) => {
  bodyHeight = height
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return bodyHeight } })
  const { container } = render(
    <MemoryRouter>
      <App>
        <Card resourcesRefs={{ items: [] }} uid='c1' widget={{} as never} widgetData={{ items: [{ resourceRefId: 'graph' }], title: 'Topology', ...data }} />
      </App>
    </MemoryRouter>,
  )
  return container
}

const frame = (container: HTMLElement) => container.querySelector<HTMLElement>('#c1-body')

describe('Card collapsedHeight', () => {
  it('a taller body is cut, fades, and says so on a button', () => {
    const container = renderCard({ collapsedHeight: 260 }, 900)
    expect(frame(container)?.dataset.cut).toBe('true')
    expect(frame(container)?.style.maxHeight).toBe('260px')
    const button = screen.getByRole('button', { name: /show all/i })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-controls')).toBe('c1-body')
  })

  it('the button opens it whole and closes it again', () => {
    const container = renderCard({ collapsedHeight: 260 }, 900)
    fireEvent.click(screen.getByRole('button', { name: /show all/i }))
    expect(frame(container)?.dataset.cut).toBeUndefined()
    expect(frame(container)?.style.maxHeight).toBe('')
    const close = screen.getByRole('button', { name: /show less/i })
    expect(close.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(close)
    expect(frame(container)?.dataset.cut).toBe('true')
  })

  it('the page names its own words', () => {
    renderCard({ collapseLabel: 'Hide graph', collapsedHeight: 260, expandLabel: 'Show full graph' }, 900)
    fireEvent.click(screen.getByRole('button', { name: 'Show full graph' }))
    expect(screen.getByRole('button', { name: 'Hide graph' })).toBeTruthy()
  })

  it('a body no taller than the cut is drawn whole: no fade, no button', () => {
    const container = renderCard({ collapsedHeight: 260 }, 200)
    expect(frame(container)?.dataset.cut).toBeUndefined()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('without the field the body is not wrapped', () => {
    const container = renderCard({}, 900)
    expect(frame(container)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
