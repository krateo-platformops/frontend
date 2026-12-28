// @vitest-environment jsdom
/**
 * The widget's `title` in the form variant: drawn once, above the sections, as the antd variant draws it above
 * its table. A form Descriptions without a title renders exactly what it rendered before.
 */
import { cleanup, render, screen } from '@testing-library/react'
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

const items: DescriptionsWidgetData['items'] = [
  { label: 'Name', value: 'owner' },
  { label: 'Wide', section: 'Spec', value: 'x' },
]

const view = (title?: string) => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='t1' widgetData={{ items, ...(title ? { title } : {}), variant: 'form' }} />
  </MemoryRouter>,
)

describe('Descriptions variant form, title', () => {
  it('draws the title once, before the first section', () => {
    const { container } = view('What you are approving')
    expect(screen.getAllByText('What you are approving')).toHaveLength(1)
    const root = container.firstElementChild as HTMLElement
    expect(root.firstElementChild?.textContent).toBe('What you are approving')
    expect(root.firstElementChild?.tagName).toBe('DIV')
    expect(root.querySelectorAll('section')).toHaveLength(2)
  })

  it('without a title the markup is what it was: the sections only', () => {
    const { container } = view()
    const root = container.firstElementChild as HTMLElement
    expect([...root.children].map((child) => child.tagName)).toEqual(['SECTION', 'SECTION'])
  })
})
