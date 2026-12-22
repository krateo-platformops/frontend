// @vitest-environment jsdom
/**
 * An item's `tags` (the value as antd Tags) and the widget's `labelColumn` (labels as a column of their own, values as another).
 * Unset, an item and the list draw what they drew before.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import Descriptions from './Descriptions'
import type { DescriptionsWidgetData } from './Descriptions'
import styles from './Descriptions.module.css'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(cleanup)

const view = (widgetData: Record<string, unknown>) => render(
  <MemoryRouter>
    <Descriptions resourcesRefs={{ items: [] }} uid='d1' widgetData={widgetData as unknown as DescriptionsWidgetData} />
  </MemoryRouter>,
).container

describe('Descriptions item tags', () => {
  it('draws one Tag per string, in order, in the colour named', () => {
    const container = view({ items: [{ label: 'Roles', tagColor: 'green', tags: ['admin', 'viewer'] }] })
    const tags = [...container.querySelectorAll<HTMLElement>('.ant-tag')]
    expect(tags.map((tag) => tag.textContent)).toEqual(['admin', 'viewer'])
    expect(tags[0].style.color).not.toBe('')
  })

  it('without tagColor the tags are neutral; without tags there are none', () => {
    expect((view({ items: [{ label: 'Roles', tags: ['a'] }] }).querySelector('.ant-tag') as HTMLElement).style.color).toBe('')
    cleanup()
    expect(view({ items: [{ label: 'Name', value: 'x' }] }).querySelector('.ant-tag')).toBeNull()
  })

  it('in the form variant too, and a form item with no value but tags is not a dash', () => {
    const container = view({ items: [{ label: 'Roles', tags: ['admin'] }], variant: 'form' })
    expect(container.querySelectorAll('.ant-tag')).toHaveLength(1)
    expect(container.textContent).not.toContain('—')
  })
})

describe('Descriptions labelColumn', () => {
  const items = [{ label: 'Name', value: 'storefront' }, { label: 'Namespace', value: 'shop' }]

  it('puts the labels in cells of their own, so they line up, and takes the frame away', () => {
    const container = view({ items, labelColumn: true })
    expect(container.querySelectorAll('.ant-descriptions-item-label')).toHaveLength(2)
    expect(container.querySelector(`.${styles.labelColumn}`)).not.toBeNull()
  })

  it('unset: each label sits before its own value in one cell, as before', () => {
    const container = view({ items })
    expect(container.querySelector('th.ant-descriptions-item-label')).toBeNull()
    expect(container.querySelector(`.${styles.labelColumn}`)).toBeNull()
  })

  it('with bordered set, the antd frame is kept', () => {
    const container = view({ bordered: true, items, labelColumn: true })
    expect(container.querySelector(`.${styles.labelColumn}`)).toBeNull()
    expect(container.querySelector('.ant-descriptions-bordered')).not.toBeNull()
  })

  it('the stylesheet removes the frame and the label fill', () => {
    const sheet = readFileSync(join(__dirname, 'Descriptions.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheet).toMatch(/\.labelColumn :global\(\.ant-descriptions-bordered \.ant-descriptions-view\)\s*\{[^}]*border:\s*0 !important;/)
    expect(sheet).toMatch(/\.ant-descriptions-item-label\)[^{]*\{[^}]*background:\s*transparent !important;/)
  })
})
