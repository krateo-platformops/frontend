// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { setFormReviewing } from '../Form/reviewPhase'

import Steps, { type StepsWidgetData } from './Steps'

/**
 * `variant: bars` is the Create composition header: the steps as columns, each under a bar that
 * says whether it is done, current or still to come, with no antd Steps underneath.
 */
const items: StepsWidgetData['items'] = [
  { link: { label: 'Change blueprint', navigateTo: '/compositions/new' }, subTitle: 'v0.4.0', title: 'meetup-site' },
  { description: 'Set parameters', title: 'Configure' },
  { description: 'Review & create', title: 'Review' },
]

const renderBars = (widgetData: StepsWidgetData) => {
  const router = createMemoryRouter([
    { element: <Steps resourcesRefs={{ items: [] }} uid='bars' widget={{} as never} widgetData={widgetData} />, path: '/' },
  ])
  return render(<RouterProvider router={router} />)
}
const states = (container: HTMLElement) =>
  [...container.querySelectorAll('li')].map((li) => li.getAttribute('data-status'))

describe('Steps — variant bars', () => {
  afterEach(() => {
    act(() => { setFormReviewing('f1', false) })
    cleanup()
  })

  it('draws each step as done, current or to come, without antd Steps', () => {
    const { container } = renderBars({ current: 1, items, variant: 'bars' })
    expect(container.querySelector('.ant-steps')).toBeNull()
    expect(states(container)).toEqual(['finish', 'process', 'wait'])
    const lis = container.querySelectorAll('li')
    expect(lis[1].getAttribute('aria-current')).toBe('step')
    expect(lis[0].textContent).toContain('Step 1 ✓')
    expect(lis[0].textContent).toContain('meetup-site')
    expect(lis[0].textContent).toContain('v0.4.0')
    expect(lis[2].textContent).toContain('Step 3')
    expect(lis[2].textContent).not.toContain('✓')
  })

  it('keeps the link, an SPA link to its page', () => {
    const { container } = renderBars({ current: 1, items, variant: 'bars' })
    const link = container.querySelector('li a')
    expect(link?.textContent).toBe('Change blueprint')
    expect(link?.getAttribute('href')).toBe('/compositions/new')
  })

  it('uses the eyebrow when set, and an item status over the computed one', () => {
    const { container } = renderBars({
      current: 0,
      items: [{ eyebrow: 'First', title: 'A' }, { status: 'error', title: 'B' }],
      variant: 'bars',
    })
    expect(container.querySelectorAll('li')[0].textContent).toContain('First')
    expect(states(container)).toEqual(['process', 'error'])
  })

  it('follows a Form review through reviewCurrent', () => {
    const { container } = renderBars({ current: 1, items, reviewCurrent: 2, variant: 'bars' })
    act(() => { setFormReviewing('f1', true) })
    expect(states(container)).toEqual(['finish', 'finish', 'process'])
  })
})
