// @vitest-environment jsdom
/**
 * Links in the rail's transcript: a page of this portal opens in the same tab through the router,
 * an external page in a new one, and anything else is not a link.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { RailLink, railLinkTarget } from './RailLink'

/** A script URL, built so the source holds no `javascript:` literal (no-script-url). */
const scriptUrl = ['javascript', 'alert(1)'].join(':')

afterEach(() => {
  cleanup()
})

describe('railLinkTarget', () => {
  const origin = 'https://portal.example'

  it.each([
    ['/compositions/demo', { kind: 'app', to: '/compositions/demo' }],
    ['https://portal.example/blueprints/x?tab=2#top', { kind: 'app', to: '/blueprints/x?tab=2#top' }],
    ['https://github.com/org/repo/blob/HEAD/a.yaml#L3', { href: 'https://github.com/org/repo/blob/HEAD/a.yaml#L3', kind: 'external' }],
    ['http://portal.example/x', { href: 'http://portal.example/x', kind: 'external' }],
    ['//evil.example/x', { kind: 'none' }],
    [scriptUrl, { kind: 'none' }],
    ['mailto:someone@example.com', { kind: 'none' }],
    ['not a url', { kind: 'none' }],
  ])('%s', (href, expected) => {
    expect(railLinkTarget(href, origin)).toEqual(expected)
  })
})

describe('RailLink', () => {
  it('an external page opens in a new tab without a referrer', () => {
    render(<RailLink href='https://github.com/org/repo'>source</RailLink>)
    const link = screen.getByRole('link', { name: 'source' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
  })

  it('a page of this portal navigates in the same tab through the router', () => {
    const router = createMemoryRouter([
      { element: <RailLink href={`${window.location.origin}/compositions/demo`}>open</RailLink>, path: '/' },
      { element: <p>composition page</p>, path: '/compositions/demo' },
    ])
    render(<RouterProvider router={router} />)
    const link = screen.getByRole('link', { name: 'open' })
    expect(link.getAttribute('target')).toBeNull()
    expect(link.getAttribute('href')).toBe('/compositions/demo')
    fireEvent.click(link)
    expect(router.state.location.pathname).toBe('/compositions/demo')
    expect(screen.getByText('composition page')).toBeTruthy()
  })

  it('outside a router an app path is still a same-tab link', () => {
    render(<RailLink href='/compositions/demo'>open</RailLink>)
    expect(screen.getByRole('link', { name: 'open' }).getAttribute('target')).toBeNull()
  })

  it('an unsafe scheme renders as plain text', () => {
    render(<RailLink href={scriptUrl} plainClassName='plain'>label</RailLink>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('label').className).toBe('plain')
  })
})
