// @vitest-environment jsdom
/**
 * Paragraph `textLinks`: a link inside the sentence, where the text names it as `{<token>}` ("48 of 120
 * shown · {all}"). A page the person cannot open is the link's words only. Without the field the text is
 * what it was.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { type AppRoute, RoutesContext, type RoutesContextType } from '../../context/RoutesContext'
import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import Paragraph, { type ParagraphWidgetData } from './Paragraph'

const NAV: AppRoute[] = [{ path: '/compositions', resourceRefId: 'compositions' }]

const routesValue: RoutesContextType = {
  deniedRoutes: [], isLoading: false, menuRoutes: NAV, registerRoutes: () => undefined, reloadRoutes: () => Promise.resolve(), routes: [{ path: '*' }], updateMenuRoutes: () => undefined,
}

const draw = (widgetData: ParagraphWidgetData, routes?: RoutesContextType) => {
  const paragraph = <Paragraph resourcesRefs={{ items: [] }} uid='p' widgetData={widgetData} />
  return render(<MemoryRouter>{routes ? <RoutesContext.Provider value={routes}>{paragraph}</RoutesContext.Provider> : paragraph}</MemoryRouter>)
}

const line = () => document.querySelector('.ant-typography') as HTMLElement

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', {
    'test.paragraph.show-all': 'Show all',
    'test.paragraph.shown': '{shown, number} of {total, number} shown · {all}',
  }, true, true)
  i18n.addResourceBundle('it', 'translation', {
    'test.paragraph.show-all': 'Mostra tutti',
    'test.paragraph.shown': '{shown, number} di {total, number} mostrati · {all}',
  }, true, true)
})
afterEach(() => {
  cleanup()
  void setLocale('en')
})

describe('Paragraph textLinks', () => {
  it('writes the link where the text names it, in the sentence', () => {
    draw({ text: '48 of 120 shown · {all}', textLinks: [{ href: '/compositions?page=all', label: 'Show all', token: 'all' }] })
    const link = screen.getByRole('link', { name: 'Show all' })
    expect(link.getAttribute('href')).toBe('/compositions?page=all')
    expect(link.getAttribute('target')).toBeNull()
    expect(line().contains(link)).toBe(true)
    expect(line().textContent).toBe('48 of 120 shown · Show all')
  })

  it('a page the person cannot open is the link\'s words, not a link', () => {
    draw({ text: '48 of 120 shown · {all}', textLinks: [{ href: '/audit', label: 'Show all', token: 'all' }] }, routesValue)
    expect(screen.queryByRole('link')).toBeNull()
    expect(line().textContent).toBe('48 of 120 shown · Show all')
  })

  it('a page in the person\'s navigation stays a link', () => {
    draw({ text: '48 of 120 shown · {all}', textLinks: [{ href: '/compositions', label: 'Show all', token: 'all' }] }, routesValue)
    expect(screen.getByRole('link', { name: 'Show all' }).getAttribute('href')).toBe('/compositions')
  })

  it('an external href opens in a new tab', () => {
    draw({ text: 'See {docs}', textLinks: [{ href: 'https://docs.example.test/x', label: 'the docs', token: 'docs' }] })
    expect(screen.getByRole('link', { name: 'the docs' }).getAttribute('target')).toBe('_blank')
  })

  it('keeps the time tokens of the text around the link', () => {
    draw({ text: '{all} · updated {ago:2020-01-01T00:00:00Z}', textLinks: [{ href: '/x', label: 'Show all', token: 'all' }] })
    expect(line().textContent).toMatch(/^Show all · updated .+/)
    expect(line().textContent).not.toContain('{ago')
  })

  it('a placeholder with no entry stays as written, and an entry with no placeholder is not drawn', () => {
    draw({ text: 'In {other}', textLinks: [{ href: '/x', label: 'Show all', token: 'all' }] })
    expect(line().textContent).toBe('In {other}')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('without textLinks the text is the plain text', () => {
    draw({ text: '48 of 120 shown · {all}' })
    expect(line().textContent).toBe('48 of 120 shown · {all}')
    expect(line().querySelector('a')).toBeNull()
  })

  it('with a textKey the catalog places the link and words it, in Italian too', async () => {
    const data = (): ParagraphWidgetData => resolveMessageKeys({
      text: '48 of 120 shown · {all}',
      textKey: 'test.paragraph.shown',
      textLinks: [{ href: '/compositions', label: 'Show all', labelKey: 'test.paragraph.show-all', token: 'all' }],
      textParams: { all: '{all}', shown: 48, total: 120 },
    })
    draw(data())
    expect(line().textContent).toBe('48 of 120 shown · Show all')
    cleanup()
    await setLocale('it')
    draw(data())
    expect(line().textContent).toBe('48 di 120 mostrati · Mostra tutti')
    expect(screen.getByRole('link', { name: 'Mostra tutti' }).getAttribute('href')).toBe('/compositions')
  })
})
