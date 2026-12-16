// @vitest-environment jsdom
/**
 * `detailsItems` on Paragraph and Alert: a keyboard-reachable "Details" disclosure holding a list of
 * text and links. Without the field neither widget changes.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import Alert from '../../widgets/Alert/Alert'
import Paragraph from '../../widgets/Paragraph/Paragraph'

afterEach(() => { cleanup() })

const items = [{ href: '/compositions/acme/web', text: 'web' }, { text: 'plain item' }, { href: 'https://docs.example.test', text: 'docs' }]

const paragraph = (extra: object = {}) => render(<MemoryRouter><Paragraph resourcesRefs={{ items: [] }} uid='p' widgetData={{ text: 'Which one?', ...extra }} /></MemoryRouter>)
const alert = (extra: object = {}) => render(<MemoryRouter><Alert resourcesRefs={{ items: [] }} uid='a' widgetData={{ title: 'No health signal', ...extra }} /></MemoryRouter>)

describe.each([['Paragraph', paragraph], ['Alert', alert]])('%s detailsItems', (_name, draw) => {
  it('is closed until opened, by keyboard, and lists text and links', async () => {
    draw({ detailsItems: items })
    const toggle = screen.getByRole('button', { name: 'Details' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('web').closest('ul')?.hidden).toBe(true)
    toggle.focus()
    await userEvent.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('web').closest('ul')?.hidden).toBe(false)
    expect(screen.getByRole('link', { name: 'web' }).getAttribute('href')).toBe('/compositions/acme/web')
    expect(screen.getByRole('link', { name: 'docs' }).getAttribute('target')).toBe('_blank')
    expect(screen.getByText('plain item').closest('a')).toBeNull()
  })

  it('takes its button text from detailsLabel', () => {
    draw({ detailsItems: items, detailsLabel: 'Show the 3 resources' })
    expect(screen.getByRole('button', { name: 'Show the 3 resources' })).toBeTruthy()
  })

  it('without items there is no disclosure', () => {
    draw({})
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
    cleanup()
    draw({ detailsItems: [] })
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
  })
})
