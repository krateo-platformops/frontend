// @vitest-environment jsdom
/**
 * frontend#1543: a crumb that links to a page of the portal changes the page through the router, as a Button's
 * navigate does, instead of loading the whole application again.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import Breadcrumb from './Breadcrumb'

const items = [
  { href: '/demo-breadcrumb-link-target', title: 'Target' },
  { href: 'https://example.com/docs', title: 'Docs' },
  { title: 'This page' },
]

const page = (
  <MemoryRouter initialEntries={['/demo-breadcrumb-link']}>
    <Routes>
      <Route element={<Breadcrumb resourcesRefs={{ items: [] }} uid='crumbs' widgetData={{ items }} />} path='/demo-breadcrumb-link' />
      <Route element={<p>The target page</p>} path='/demo-breadcrumb-link-target' />
    </Routes>
  </MemoryRouter>
)

afterEach(() => { cleanup() })

describe('Breadcrumb — links', () => {
  it('a crumb to a page of the portal opens it through the router', () => {
    render(page)
    fireEvent.click(screen.getByRole('link', { name: 'Target' }))

    expect(screen.getByText('The target page')).toBeTruthy()
  })

  it('another address stays an ordinary link, and the last crumb is no link', () => {
    render(page)

    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('href')).toBe('https://example.com/docs')
    expect(screen.queryByRole('link', { name: 'This page' })).toBeNull()
  })
})
