// @vitest-environment jsdom
/**
 * A child that says it is hidden (a Card with `hidden: true`) draws nothing, and the Row must not keep a hole for it: its column is left EMPTY
 * (no node rendered into it), and Row.module.css takes an empty column out of the layout, so the neighbours keep the span they declare and a
 * wrapped line adds no gap. A Row whose every column is empty is hidden as a whole. In a Flex a hidden child leaves no node at all, so the gap
 * falls only between the children that are there. These tests read the DOM that is left; the CSS rules are asserted from the stylesheet.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'
import Flex from '../Flex/Flex'

import Row from './Row'
import type { RowWidgetData } from './Row'

// A child named `hid-…` is a hidden Card: its renderer returns null.
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    if (widgetEndpoint.includes('/hid')) { return null }
    if (widgetEndpoint.includes('/load')) { return <div className='ant-skeleton' /> }
    if (widgetEndpoint.includes('/fail')) { return <div role='alert'>failed</div> }
    return <div data-testid='rendered'>{widgetEndpoint}</div>
  },
}))

const refs = (ids: string[]): ResourcesRefs => ({ items: ids.map((id) => ({ id, path: `/widgets/${id}` })) } as unknown as ResourcesRefs)
const rowOf = (items: Array<{ resourceRefId: string; size?: number }>): RowWidgetData => ({ items } as RowWidgetData)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const cols = (container: HTMLElement) => [...container.querySelectorAll('.ant-col')]
const css = readFileSync(join(process.cwd(), 'src/widgets/Row/Row.module.css'), 'utf8')

describe('a hidden child in a Row', () => {
  it('alone: its column is empty, so the stylesheet can take it out', () => {
    const { container } = render(<Row resourcesRefs={refs(['hid-a'])} uid='r' widgetData={rowOf([{ resourceRefId: 'hid-a', size: 24 }])} />)
    expect(cols(container).map((column) => column.childNodes.length)).toEqual([0])
    expect(cols(container).every((column) => column.matches(':empty'))).toBe(true)
  })

  it('beside a visible one: the visible column keeps the span it declares, the hidden one is the only empty column', () => {
    const { container } = render(<Row resourcesRefs={refs(['hid-a', 'b'])} uid='r' widgetData={rowOf([{ resourceRefId: 'hid-a', size: 8 }, { resourceRefId: 'b', size: 16 }])} />)
    const all = cols(container)
    expect(all.map((column) => column.matches(':empty'))).toEqual([true, false])
    expect(all[1].className).toContain('ant-col-16')
    expect(container.querySelectorAll('[data-testid="rendered"]')).toHaveLength(1)
  })

  it('CONTROL: with no hidden child no column is empty', () => {
    const { container } = render(<Row resourcesRefs={refs(['a', 'b'])} uid='r' widgetData={rowOf([{ resourceRefId: 'a', size: 8 }, { resourceRefId: 'b', size: 16 }])} />)
    expect(cols(container).filter((column) => column.matches(':empty'))).toHaveLength(0)
  })

  it('a column whose child is still loading, or has failed, is NOT empty: it keeps its place and says so', () => {
    const { container } = render(<Row resourcesRefs={refs(['load-a', 'fail-b', 'hid-c'])} uid='r' widgetData={rowOf([{ resourceRefId: 'load-a', size: 8 }, { resourceRefId: 'fail-b', size: 8 }, { resourceRefId: 'hid-c', size: 8 }])} />)
    expect(cols(container).map((column) => column.matches(':empty'))).toEqual([false, false, true])
  })

  it('the stylesheet removes an empty column and a row of only empty columns from the layout', () => {
    expect(css).toMatch(/\.ant-row > \.ant-col:empty\)\s*\{\s*display: none;/)
    expect(css).toMatch(/\.row:not\(:has\(:global\(\.ant-row > \.ant-col:not\(:empty\)\)\)\)\s*\{\s*display: none;/)
  })
})

describe('a hidden child in a Flex', () => {
  it('leaves no node: the gap falls between the children that are there', () => {
    const { container } = render(<Flex resourcesRefs={refs(['a', 'hid-b', 'c'])} uid='f' widgetData={{ allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'a' }, { resourceRefId: 'hid-b' }, { resourceRefId: 'c' }], vertical: true }} />)
    const flex = container.querySelector('.ant-flex') as HTMLElement
    expect(flex.children).toHaveLength(2)
  })
})
