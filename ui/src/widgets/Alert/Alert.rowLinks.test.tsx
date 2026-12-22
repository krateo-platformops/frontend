// @vitest-environment jsdom
/**
 * `rowItems[].href`: a line of the Alert's open list is a link. It is the same link as `detailsItems[].href` (one component), so a portal path
 * stays in the tab through the router, anything else opens in a new tab, and a line without `href` stays text.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import Alert, { type AlertWidgetData } from './Alert'

afterEach(() => { cleanup() })

const draw = (widgetData: AlertWidgetData) =>
  render(<MemoryRouter><Alert resourcesRefs={{ items: [] }} uid='a' widgetData={widgetData} /></MemoryRouter>)

// The refusals are the shared component's: the test only says a row is held to exactly what a details item is, hostile values included.
// eslint-disable-next-line no-script-url -- a hostile value on purpose
const hrefs = ['/groups/g-ops', 'https://docs.example.test/x', '//evil.example.test/x', '/\\evil', 'javascript:alert(1)', '']

describe('Alert rowItems[].href', () => {
  it('draws a portal path as a link in the same tab, anything else in a new tab, and a line without href as text', () => {
    draw({ rowItems: [{ href: '/groups/g-ops', text: 'Group ops' }, { href: 'https://docs.example.test/x', text: 'Docs' }, { text: 'A rule line' }], title: 'T' })
    expect(screen.getByRole('link', { name: 'Group ops' }).getAttribute('href')).toBe('/groups/g-ops')
    expect(screen.getByRole('link', { name: 'Group ops' }).getAttribute('target')).toBeNull()
    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText('A rule line').closest('a')).toBeNull()
  })

  it('is open straight away: no disclosure, the list is visible', () => {
    draw({ rowItems: [{ href: '/groups/g-ops', text: 'Group ops' }], title: 'T' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Group ops').closest('ul')?.hidden).toBeFalsy()
  })

  it('treats every href exactly as detailsItems does (same component, same refusals)', () => {
    const linkOf = (data: AlertWidgetData, text: string) => {
      draw(data)
      // The details list is closed but in the DOM, so its links are found by text either way.
      const anchor = screen.getByText(text).closest('a')
      const out = anchor ? { href: anchor.getAttribute('href'), rel: anchor.getAttribute('rel'), target: anchor.getAttribute('target') } : null
      cleanup()
      return out
    }
    for (const href of hrefs) {
      const row = linkOf({ rowItems: [{ href, text: 'Line' }], title: 'T' }, 'Line')
      const detail = linkOf({ detailsItems: [{ href, text: 'Line' }], title: 'T' }, 'Line')
      expect(row, `href ${JSON.stringify(href)}`).toEqual(detail)
    }
  })

  it('control: the plain rows and keyed lines without href are unchanged text', () => {
    draw({ rowItems: [{ text: 'keyed' }], rows: ['plain'], title: 'T' })
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect([...document.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['plain', 'keyed'])
  })

  it('the compact alert links its lines too', () => {
    draw({ compact: true, description: 'd', rowItems: [{ href: '/groups/g-ops', text: 'Group ops' }], title: 'T' })
    expect(screen.getByRole('link', { name: 'Group ops' }).getAttribute('href')).toBe('/groups/g-ops')
  })
})
