// @vitest-environment jsdom
/**
 * The folded list is a control, and is announced as one: a button with `aria-expanded` and
 * `aria-controls`, in the Tab order, toggled by Enter and by Space; and the markup it makes passes axe.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions, { type DescriptionsWidgetData } from './Descriptions'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

// jsdom has no layout or paint, so axe cannot judge colour contrast here; the rest of its rules run.
const violations = async (container: HTMLElement) => (await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })).violations

const items: DescriptionsWidgetData['items'] = [{
  foldAfter: 2,
  label: 'Usage',
  lines: [{ note: 'per second', text: 'requests' }, { text: 'bytes' }, { text: 'jobs' }, { text: 'users' }],
  note: 'Approving covers all of these',
}]

const view = (variant?: 'form') => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='a11y' widgetData={{ items, ...(variant ? { variant } : {}) }} />
  </MemoryRouter>,
)

describe.each([['default', undefined], ['form', 'form']] as const)('Descriptions lines accessibility, %s variant', (_name, variant) => {
  it('is a button in the Tab order, and Enter and Space toggle it', async () => {
    view(variant)
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: 'and 2 more' })
    expect(toggle.getAttribute('tabindex')).toBe('0')

    await user.tab()
    expect(document.activeElement).toBe(toggle)

    await user.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.textContent).toBe('Show fewer')
    await user.keyboard(' ')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toBe('and 2 more')
  })

  it('has no axe violations, collapsed or open', async () => {
    const { container } = view(variant)
    expect(await violations(container)).toEqual([])
    await userEvent.setup().click(screen.getByRole('button'))
    expect(await violations(container)).toEqual([])
  })
})
