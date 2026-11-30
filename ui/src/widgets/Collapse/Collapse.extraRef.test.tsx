// @vitest-environment jsdom
/**
 * A panel's `extraRefId`: a widget at the end of the header (a Dropdown of the panel's own actions).
 * It is a control inside a header that is itself a button, so using it must not open or fold the panel;
 * it shows while the panel is folded; one the caller may not use (denied, so absent from the refs) draws nothing.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))
vi.mock('../../components/RefChild', () => ({ default: ({ resourceRefId }: { resourceRefId: string }) => <span data-testid='body'>{resourceRefId}</span> }))
// The header widget is fetched by endpoint; here it is a button that says which one it is.
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <button data-testid='menu' type='button'>{widgetEndpoint}</button>,
}))

import Collapse, { type CollapseWidgetData } from './Collapse'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const widgetData: CollapseWidgetData = {
  defaultActiveKey: ['recent'],
  items: [
    { extraRefId: 'menu-recent', key: 'recent', label: 'Recent changes', resourceRefId: 'recent-body' },
    { extraRefId: 'menu-denied', key: 'quiet', label: 'Quiet', resourceRefId: 'quiet-body' },
    { key: 'plain', label: 'Plain', resourceRefId: 'plain-body' },
  ],
}

const refs = { items: [{ allowed: true, id: 'menu-recent', path: '/call?m=recent', payload: {}, verb: 'GET' as const }] }

const renderCollapse = () => render(
  <MemoryRouter>
    <App>
      <Collapse resourcesRefs={refs} uid='sections' widgetData={widgetData} />
    </App>
  </MemoryRouter>,
)

const header = (title: string) => screen.getByText(title).closest('[aria-expanded]') as HTMLElement

describe('Collapse extraRefId', () => {
  it('draws the widget in the header of its own panel only', () => {
    renderCollapse()
    expect(screen.getAllByTestId('menu')).toHaveLength(1)
    expect(header('Recent changes').parentElement!.contains(screen.getByTestId('menu'))).toBe(true)
  })

  it('a click on it does not fold the open panel', () => {
    renderCollapse()
    expect(header('Recent changes').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByTestId('menu'))
    expect(header('Recent changes').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(header('Recent changes'))
    expect(header('Recent changes').getAttribute('aria-expanded')).toBe('false')
  })

  it('a key on it does not toggle the panel either, and the menu stays while the panel is folded', () => {
    renderCollapse()
    fireEvent.click(header('Recent changes'))
    expect(header('Recent changes').getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(screen.getByTestId('menu'), { key: 'Enter' })
    fireEvent.keyUp(screen.getByTestId('menu'), { key: 'Enter' })
    expect(header('Recent changes').getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('menu')).toBeTruthy()
  })
})

describe('Collapse with no panel', () => {
  it('draws nothing at all', () => {
    const { container } = render(
      <MemoryRouter>
        <App>
          <Collapse resourcesRefs={refs} uid='empty' widgetData={{ items: [] }} />
        </App>
      </MemoryRouter>,
    )
    expect(container.querySelector('.ant-collapse')).toBeNull()
  })
})
