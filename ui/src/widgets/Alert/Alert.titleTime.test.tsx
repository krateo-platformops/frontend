// @vitest-environment jsdom
/**
 * A title is a row with a gap between its text and its tag. A time token cuts the text into pieces, and each piece used to be an item of
 * that row, so the gap opened inside the sentence. The text is ONE item, whatever it holds.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Alert, { type AlertWidgetData } from './Alert'

const titleRow = (widgetData: AlertWidgetData, name: 'compactTitle' | 'title') =>
  render(<Alert resourcesRefs={{ items: [] }} uid='a' widgetData={widgetData} />).container.querySelector(`.ant-alert-title [class*="${name}"]`)

const TITLE = 'Paused since {moment:2026-12-25T06:40:00Z}.'

describe('an alert title with a time in it', () => {
  afterEach(() => { cleanup() })

  it.each([
    ['compactTitle', { compact: true, title: TITLE }],
    ['compactTitle', { compact: true, tag: 'Paused', title: TITLE }],
    ['title', { tag: 'Paused', title: TITLE }],
  ] as const)('keeps the text one item of the row (%s, %o)', (name, data) => {
    const row = titleRow({ ...data, type: 'info' }, name)
    const items = [...(row?.childNodes ?? [])]
    expect(items).toHaveLength('tag' in data ? 2 : 1)
    expect(items[0].textContent).toMatch(/^Paused since .+\.$/)
    expect(items[0].textContent).not.toContain('{moment')
  })
})

describe('a line of an alert with a time in it', () => {
  afterEach(() => { cleanup() })

  const LINE = 'Northwind Foods: no newer list since {moment:2026-12-31T10:47:00Z}.'
  const lines = (widgetData: AlertWidgetData) =>
    [...render(<Alert resourcesRefs={{ items: [] }} uid='a' widgetData={widgetData} />).container.querySelectorAll('li')]

  it.each([
    ['plain box', {}],
    ['compact box', { compact: true }],
    ['folded', { rowsFold: { label: 'All lists', open: true } }],
  ] as const)('writes the time of a keyed line (%s)', (_name, extra) => {
    const [line] = lines({ ...extra, rowItems: [{ text: LINE }], title: 'Lists', type: 'warning' })
    expect(line.textContent).toMatch(/^Northwind Foods: no newer list since .+\.$/)
    expect(line.textContent).not.toContain('{moment')
    expect(line.querySelector('time')?.getAttribute('datetime')).toContain('2026-12-31T10:47:00')
  })

  it('writes it inside the link of a line that has one', () => {
    const [line] = lines({ rowItems: [{ href: '/service-desk', text: LINE }], title: 'Lists', type: 'warning' })
    expect(line.querySelector('a time')).not.toBeNull()
  })

  it('shows a plain line as it is: it can be raw output', () => {
    const [line] = lines({ rows: [LINE], title: 'Lists', type: 'warning' })
    expect(line.textContent).toBe(LINE)
  })
})
