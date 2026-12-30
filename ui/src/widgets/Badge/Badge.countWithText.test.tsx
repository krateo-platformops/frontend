// @vitest-environment jsdom
/**
 * A `count` with a `text` (frontend#1539): antd draws `text` only next to a status dot, and given both it stretched the number's pill
 * to the width of the text. Now the number's pill comes first and the text beside it; with a status dot the text stays its label.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Badge from './Badge'
import type { BadgeWidgetData } from './Badge'

afterEach(cleanup)

const draw = (widgetData: Partial<BadgeWidgetData>) =>
  render(<Badge resourcesRefs={{ items: [] }} uid='b' widgetData={widgetData as BadgeWidgetData} />).container

describe('Badge count and text', () => {
  it('draws the number in its own pill and the text beside it', () => {
    const container = draw({ count: 5, text: 'open requests' })
    const pill = container.querySelector('.ant-badge-count') as HTMLElement

    expect(pill.textContent).toBe('5')
    expect(container.textContent).toBe('5open requests')
    expect(pill.textContent).not.toContain('open requests')
    // antd's status-text, which it lays out against a status dot, is what pressed the text onto the number.
    expect(container.querySelector('.ant-badge-status-text')).toBeNull()
  })

  it('keeps the text as the label of a status dot', () => {
    const container = draw({ count: 5, status: 'success', text: 'Healthy' })

    expect(container.querySelector('.ant-badge-status-text')?.textContent).toBe('Healthy')
  })

  it('a count alone is drawn as before', () => {
    expect(draw({ count: 3 }).querySelector('.ant-badge-count')?.textContent).toBe('3')
  })
})
