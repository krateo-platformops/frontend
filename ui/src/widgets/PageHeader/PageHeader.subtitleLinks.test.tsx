// @vitest-environment jsdom
/**
 * PageHeader `subtitleLinks`: a link inside the subtitle, where the text names it as `{<token>}`.
 * Without the field the subtitle is what it was.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import PageHeader, { type PageHeaderWidgetData } from './PageHeader'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div /> }))

const renderHeader = (widgetData: Partial<PageHeaderWidgetData>) => render(
  <MemoryRouter>
    <PageHeader resourcesRefs={{ items: [] }} uid='ph' widgetData={{ items: [], title: 'Role', ...widgetData }} />
  </MemoryRouter>,
)

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.header.subtitle': 'Composition · {namespace} · in this cluster' }, true, true)
  i18n.addResourceBundle('it', 'translation', { 'test.header.subtitle': 'Composizione · {namespace} · in questo cluster' }, true, true)
})
afterEach(() => {
  cleanup()
  void setLocale('en')
})

const subtitle = () => document.querySelector('.ant-typography:not(h1)') as HTMLElement

describe('PageHeader subtitleLinks', () => {
  it('writes the link where the text names it, in the subtitle line', () => {
    renderHeader({ subtitle: 'Composition · {namespace} · ready', subtitleLinks: [{ href: '/compositions?namespace=acme', label: 'acme', token: 'namespace' }] })
    const link = screen.getByRole('link', { name: 'acme' })
    expect(link.getAttribute('href')).toBe('/compositions?namespace=acme')
    expect(subtitle().contains(link)).toBe(true)
    expect(subtitle().textContent).toBe('Composition · acme · ready')
  })

  it('keeps the time tokens of the text around the link', () => {
    renderHeader({ subtitle: '{namespace} · created {ago:2020-01-01T00:00:00Z}', subtitleLinks: [{ href: '/x', label: 'acme', token: 'namespace' }] })
    expect(subtitle().textContent).toMatch(/^acme · created .+/)
    expect(subtitle().textContent).not.toContain('{ago')
  })

  it('an external href opens in a new tab', () => {
    renderHeader({ subtitle: 'See {docs}', subtitleLinks: [{ href: 'https://docs.example.test/x', label: 'the docs', token: 'docs' }] })
    expect(screen.getByRole('link', { name: 'the docs' }).getAttribute('target')).toBe('_blank')
  })

  it('a placeholder with no entry stays as written, and an entry with no placeholder is not drawn', () => {
    renderHeader({ subtitle: 'In {other}', subtitleLinks: [{ href: '/x', label: 'acme', token: 'namespace' }] })
    expect(subtitle().textContent).toBe('In {other}')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('without subtitleLinks the subtitle is the plain text', () => {
    renderHeader({ subtitle: 'Composition · {namespace}' })
    expect(subtitle().textContent).toBe('Composition · {namespace}')
    expect(subtitle().querySelector('a')).toBeNull()
  })

  it('with a subtitleKey the catalog places the link, in Italian too', async () => {
    const data = (): Partial<PageHeaderWidgetData> => resolveMessageKeys({
      subtitle: 'Composition · {namespace} · in this cluster',
      subtitleKey: 'test.header.subtitle',
      subtitleLinks: [{ href: '/compositions', label: 'acme', token: 'namespace' }],
      subtitleParams: { namespace: '{namespace}' },
    })
    renderHeader(data())
    expect(subtitle().textContent).toBe('Composition · acme · in this cluster')
    cleanup()
    await setLocale('it')
    renderHeader(data())
    expect(subtitle().textContent).toBe('Composizione · acme · in questo cluster')
    expect(screen.getByRole('link', { name: 'acme' })).toBeTruthy()
  })
})
