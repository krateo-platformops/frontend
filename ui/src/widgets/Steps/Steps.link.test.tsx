// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Steps from './Steps'

/**
 * Step 1 of Create composition is finished on the form's page, and the reader may want another
 * blueprint. `link` draws "Change blueprint" under that step, an SPA link to step 1's page.
 */
describe('Steps — a step link', () => {
  beforeAll(() => {
    const noop = () => undefined
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        addEventListener: noop,
        addListener: noop,
        dispatchEvent: () => false,
        matches: false,
        media: query,
        onchange: null,
        removeEventListener: noop,
        removeListener: noop,
      }),
      writable: true,
    })
  })
  afterEach(cleanup)

  const renderAt = (items: Parameters<typeof Steps>[0]['widgetData']['items']) => {
    const router = createMemoryRouter([
      { element: <Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 1, items }} />, path: '/compositions/new/:ns/:name' },
      { element: <p>step one</p>, path: '/compositions/new' },
    ], { initialEntries: ['/compositions/new/krateo-system/meetup-site'] })
    render(<RouterProvider router={router} />)
    return router
  }

  it('draws the link under the description and navigates in the app', () => {
    const router = renderAt([
      { description: 'meetup-site', link: { label: 'Change blueprint', navigateTo: '/compositions/new' }, title: 'Blueprint' },
      { title: 'Configure' },
      { title: 'Review' },
    ])
    expect(screen.getByText('meetup-site')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Change blueprint' })
    expect(link.getAttribute('href')).toBe('/compositions/new')
    fireEvent.click(link)
    expect(router.state.location.pathname).toBe('/compositions/new')
    expect(screen.getByText('step one')).toBeTruthy()
  })

  it('draws no link when a step has none', () => {
    renderAt([{ description: 'meetup-site', title: 'Blueprint' }, { title: 'Configure' }])
    expect(screen.queryByRole('link')).toBeNull()
  })
})
