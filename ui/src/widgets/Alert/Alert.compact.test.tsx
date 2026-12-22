// @vitest-environment jsdom
/**
 * `compact`: a denser alert. The title and the description are one row in the title slot (so antd draws its one-line
 * alert), the description follows the title after a dot when it fits, and it stays closable and keeps its type.
 * Unset, the alert is the one pinned in Alert.unchanged.test.tsx. The wrapping itself is measured in a browser
 * (visual/alertCompact.spec.ts); jsdom has no layout.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Alert, { type AlertWidgetData } from './Alert'

const draw = (widgetData: AlertWidgetData) =>
  render(<Alert resourcesRefs={{ items: [] }} uid='a' widgetData={widgetData} />).container

describe('Alert compact', () => {
  afterEach(() => { cleanup() })

  it('is the same alert as before when the flag is false or unset', () => {
    const data: AlertWidgetData = { description: 'Some text.', title: 'Heads up', type: 'info' }
    expect(draw({ ...data, compact: false }).innerHTML).toBe(draw(data).innerHTML)
  })

  it('puts the title and the description in the title slot, and draws no description section', () => {
    const container = draw({ compact: true, description: 'The write was refused.', title: 'Could not save', type: 'error' })
    const title = container.querySelector('.ant-alert-title')
    expect(title?.textContent).toContain('Could not save')
    expect(title?.textContent).toContain('The write was refused.')
    expect(container.querySelector('.ant-alert-description')).toBeNull()
    expect(container.querySelector('.ant-alert-with-description')).toBeNull()
  })

  it('keeps the type colour for every type', () => {
    for (const type of ['error', 'info', 'success', 'warning'] as const) {
      const container = draw({ compact: true, description: 'text', title: 'title', type })
      expect(container.querySelector(`.ant-alert-${type}`), type).not.toBeNull()
      cleanup()
    }
  })

  it('stays closable: antd draws its close button, as without the flag', () => {
    const closable = (compact: boolean) => draw({ closable: true, compact, description: 'text', title: 'title' }).querySelector('.ant-alert-close-icon')
    expect(closable(true)).not.toBeNull()
    cleanup()
    expect(closable(false)).not.toBeNull()
  })

  it('draws no description part when there is none, and keeps the tag beside the title', () => {
    const container = draw({ compact: true, tag: 'Degraded', title: 'This part', type: 'error' })
    expect(container.querySelector('.ant-tag')?.textContent).toBe('Degraded')
    expect(container.querySelectorAll('[class*="compactDescription"]')).toHaveLength(0)
  })

  it('keeps rows and details under the row, in the same slot: the box stays the compact one', () => {
    const container = draw({ compact: true, description: 'Two parts.', details: 'The full message.', rows: ['alpha', 'beta'], title: 'Parts', type: 'warning' })
    const title = container.querySelector('.ant-alert-title')
    expect(title?.textContent).toContain('Two parts.')
    expect(title?.textContent).toContain('alpha')
    expect(container.querySelector('.ant-alert-description')).toBeNull()
    expect(container.querySelector('.ant-alert-with-description')).toBeNull()
  })

  it('applies to an alert whose rows are folded: the disclosure button is in the title slot, no tall alert', () => {
    const container = draw({ compact: true, rows: ['alpha', 'beta'], rowsFold: { label: 'Show 2 fields' }, title: 'Registry outage', type: 'error' })
    expect(container.querySelector('.ant-alert-with-description')).toBeNull()
    const toggle = container.querySelector('.ant-alert-title button[aria-expanded]')
    expect(toggle?.textContent).toContain('Show 2 fields')
    expect(toggle?.getAttribute('aria-expanded')).toBe('false')
  })
})
