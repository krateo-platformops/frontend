// @vitest-environment jsdom
/** The context strip names the page by the nav entry's own title (what the sidebar shows), not by the route slug. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { RoutesContext, type RoutesContextType } from '../../context/RoutesContext'

import { ContextStrip, pageNameOf } from './ContextStrip'
import type { PageContextEnvelope } from './types'

afterEach(cleanup)

const context = { focus: 'Compositions', route: '/compositions', widgets: [] } as unknown as PageContextEnvelope
const menu = (title: string): RoutesContextType => ({ deniedRoutes: [], isLoading: false, menuRoutes: [{ path: '/compositions', resourceRefId: 'x', title }], registerRoutes: () => undefined, reloadRoutes: () => Promise.resolve(), routes: [], updateMenuRoutes: () => undefined })

describe('pageNameOf', () => {
  it('takes the nav entry\'s title for the current route', () => {
    expect(pageNameOf(context, [{ path: '/compositions', title: 'Composizioni' }])).toBe('Composizioni')
  })

  it.each([
    ['no menu', undefined],
    ['no entry for this route', [{ path: '/blueprints', title: 'Blueprint' }]],
    ['an entry with no title', [{ path: '/compositions' }]],
  ])('falls back to the prettified route: %s', (_label, routes) => {
    expect(pageNameOf(context, routes)).toBe('Compositions')
  })
})

describe('the strip', () => {
  it('shows the translated title the sidebar shows', () => {
    render(<RoutesContext.Provider value={menu('Composizioni')}><ContextStrip context={context} /></RoutesContext.Provider>)
    expect(screen.getByTestId('agentiko-context-strip').textContent).toContain('Composizioni')
    expect(screen.getByTestId('agentiko-context-strip').textContent).not.toContain('Compositions')
  })

  it('without a routes provider it shows the prettified route', () => {
    render(<ContextStrip context={context} />)
    expect(screen.getByTestId('agentiko-context-strip').textContent).toContain('Compositions')
  })

  it('reads as ONE inline text flow beside the icon, not as separate flex columns', () => {
    render(<ContextStrip context={context} />)
    const strip = screen.getByTestId('agentiko-context-strip')
    // the strip is a flex row: an icon and one text block, so the name and the words around it wrap together
    const items = [...strip.children]
    expect(items).toHaveLength(2)
    expect(items[1].tagName).toBe('SPAN')
    expect(items[1].textContent).toContain('Compositions')
    expect(items[1].querySelector('b')?.textContent).toBe('Compositions')
  })
})
