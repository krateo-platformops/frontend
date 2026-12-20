// @vitest-environment jsdom
/**
 * `subPrimaryTextLinks[].actionId`: a caption word that runs one of the Listy's actions with the tile's item as payload, instead of
 * navigating. An action the Listy does not define, or whose resource the caller may not use, is plain text.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
const handleAction = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const items = [{ label: 'Versions', name: 'storefront', value: 3 }]
const template = (link: Record<string, unknown>): ItemTemplate => ({
  navigateTo: '/tile',
  primaryText: '{label}',
  rowVariant: 'statistic',
  secondaryText: '{value}',
  subPrimaryText: 'updates: {impact}',
  subPrimaryTextLinks: [{ label: 'See what changes', token: 'impact', ...link }],
})
const actions = { rest: [{ id: 'preview', resourceRefId: 'preview-ref', type: 'rest' }] } as never

const draw = (link: Record<string, unknown>, extra: Record<string, unknown> = {}) => render(
  <MemoryRouter><App><ListView actions={actions} itemTemplate={template(link)} items={items} rowKey='k' {...extra} /></App></MemoryRouter>,
)

afterEach(() => {
  cleanup()
  handleAction.mockReset()
})

describe('Listy caption link with actionId', () => {
  it('draws a button and runs the action with the tile\'s item, not the tile\'s navigation', () => {
    draw({ actionId: 'preview' })
    screen.getByRole('button', { name: 'See what changes' }).click()
    expect(handleAction).toHaveBeenCalledTimes(1)
    expect(handleAction.mock.calls[0][0]).toMatchObject({ id: 'preview' })
    expect(handleAction.mock.calls[0][2]).toMatchObject({ name: 'storefront' })
  })

  it('an action the caller may not use draws the words as plain text', () => {
    draw({ actionId: 'preview' }, { deniedRefIds: ['preview-ref'] })
    expect(screen.queryByRole('button', { name: 'See what changes' })).toBeNull()
    expect(screen.getByText(/See what changes/)).toBeTruthy()
  })

  it('an id the widget does not define is plain text and one console warning names it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    draw({ actionId: 'nope' })
    expect(screen.queryByRole('button', { name: 'See what changes' })).toBeNull()
    expect(screen.getByText(/See what changes/)).toBeTruthy()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain('"nope"')
    warn.mockRestore()
  })

  it('with an href and no actionId it is the link it was', () => {
    draw({ href: '/changes' })
    expect(screen.getByRole('link', { name: 'See what changes' }).getAttribute('href')).toBe('/changes')
    expect(handleAction).not.toHaveBeenCalled()
  })
})
