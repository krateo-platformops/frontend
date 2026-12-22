// @vitest-environment jsdom
/**
 * WidgetForbidden and WidgetNotFound are not dead ends: Go back (one in-app history step, else the navigation's first
 * page) and Copy details (the support line with what identifies the widget).
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RoutesContext } from '../../context/RoutesContext'

import { WidgetForbidden, widgetIdentityOf, WidgetNotFound } from './WidgetStates'

const copied = vi.hoisted(() => ({ text: '' }))
vi.mock('react-copy-to-clipboard-ts', () => ({
  CopyToClipboard: ({ children, onCopy, text }: { children: React.ReactElement<{ onClick?: () => void }>; onCopy: () => void; text: string }) => (
    <span onClickCapture={() => { copied.text = text; onCopy() }}>{children}</span>
  ),
}))

afterEach(() => {
  cleanup()
  copied.text = ''
  window.history.replaceState(null, '')
})

const identity = { name: 'pods', namespace: 'krateo-system', resource: 'tables', status: 403 }

const renderAt = (ui: React.ReactElement, home?: string) => render(
  <RoutesContext.Provider value={home ? { menuRoutes: [{ title: home }] } as never : undefined}>
    <MemoryRouter initialEntries={['/', '/compositions/demo']} initialIndex={1}>
      <Routes>
        <Route element={<p>home page</p>} path='/' />
        <Route element={ui} path='/compositions/demo' />
      </Routes>
    </MemoryRouter>
  </RoutesContext.Provider>,
)

describe('widgetIdentityOf', () => {
  it('reads resource, name and namespace from the endpoint', () => {
    expect(widgetIdentityOf('/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=pods&namespace=krateo-system', 404))
      .toEqual({ name: 'pods', namespace: 'krateo-system', resource: 'tables', status: 404 })
    expect(widgetIdentityOf('/call?resource=tables')).toEqual({ name: undefined, namespace: undefined, resource: 'tables', status: undefined })
  })
})

describe.each([
  ['WidgetForbidden', WidgetForbidden, 'widget-forbidden'],
  ['WidgetNotFound', WidgetNotFound, 'widget-notfound'],
])('%s: a way out', (_name, State, testId) => {
  it('with no in-app step behind the page, the button goes to the navigation\'s first page', () => {
    renderAt(<State identity={identity} />, 'Dashboard')
    expect(screen.getByTestId(testId)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Go to Dashboard' }))
    expect(screen.getByText('home page')).toBeTruthy()
  })

  it('without a navigation, it names no page', () => {
    renderAt(<State identity={identity} />)
    expect(screen.getByRole('button', { name: 'Go to the first page' })).toBeTruthy()
  })

  it('with an in-app step behind the page, the button is Go back', () => {
    window.history.replaceState({ idx: 1 }, '')
    renderAt(<State identity={identity} />, 'Dashboard')
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expect(screen.getByText('home page')).toBeTruthy()
  })

  it('Copy details copies the address and what identifies the widget', () => {
    renderAt(<State identity={identity} />, 'Dashboard')
    fireEvent.click(screen.getByRole('button', { name: /Copy details/ }))
    expect(copied.text).toContain('/compositions/demo')
    expect(copied.text).toContain('tables/pods')
    expect(copied.text).toContain('namespace: krateo-system')
    expect(copied.text).toContain('HTTP 403')
    expect(screen.getAllByText('Copied').length).toBeGreaterThan(0)
  })

  it('offers no Request access and no Retry', () => {
    renderAt(<State identity={identity} />, 'Dashboard')
    expect(screen.queryByRole('button', { name: /request access/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
  })

  it('a part of a page: both buttons are ordinary, Copy details first', () => {
    renderAt(<State identity={identity} />, 'Dashboard')
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([expect.stringContaining('Copy details'), expect.stringContaining('Go')])
    expect(buttons.some((button) => button.className.includes('ant-btn-primary'))).toBe(false)
  })

  it('the whole page: Go back is the primary button, first', () => {
    renderAt(<State identity={identity} wholePage />, 'Dashboard')
    const buttons = screen.getAllByRole('button')
    expect(buttons[0]?.textContent).toContain('Go')
    expect(buttons[0]?.className).toContain('ant-btn-primary')
    expect(buttons.slice(1).some((button) => button.className.includes('ant-btn-primary'))).toBe(false)
  })

  it('on a public page there is no Go back, only Copy details', () => {
    render(
      <MemoryRouter initialEntries={['/public/status']}>
        <Routes><Route element={<State identity={identity} />} path='/public/:slug' /></Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: /go back|go to/i })).toBeNull()
    expect(screen.getByRole('button', { name: /copy/i })).toBeTruthy()
  })
})
