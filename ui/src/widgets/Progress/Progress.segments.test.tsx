// @vitest-environment jsdom
/**
 * `segments`: a line in parts, each its own colour, with a left-aligned legend ("● 6 Ready · ● 1 Converging").
 * Unset, the widget draws its antd Progress as before.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { getColorCode } from '../../theme/palette'

import Progress from './Progress'
import type { ProgressWidgetData } from './Progress'

afterEach(cleanup)

const segments: NonNullable<ProgressWidgetData['segments']> = [
  { color: 'green', label: '6 Ready', percent: 85.7 },
  { color: 'orange', label: '1 Converging', percent: 14.3 },
]
const draw = (widgetData: Partial<ProgressWidgetData>) => render(
  <Progress resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], ...widgetData } as ProgressWidgetData} />,
).container
const probe = (color: string) => {
  const el = document.createElement('span')
  el.style.background = color
  return el.style.background
}

describe('Progress segments', () => {
  it('writes the legend, one entry per segment in order, and draws no antd bar', () => {
    const container = draw({ percent: 40, segments })
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['6 Ready', '1 Converging'])
    expect(container.querySelector('.ant-progress')).toBeNull()
  })

  it('each segment fills its share of the track in its own colour', () => {
    const parts = [...draw({ segments }).querySelectorAll<HTMLElement>('[class*="segment"]:not([class*="segments"])')]
    expect(parts.map((part) => part.style.width)).toEqual(['85.7%', '14.3%'])
    expect(parts.map((part) => part.style.background)).toEqual([probe(getColorCode('green')), probe(getColorCode('orange'))])
  })

  it('a total above 100 is cut at the end of the track', () => {
    const parts = [...draw({ segments: [{ color: 'green' as const, label: 'a', percent: 70 }, { color: 'red' as const, label: 'b', percent: 70 }] }).querySelectorAll<HTMLElement>('[class*="segment"]:not([class*="segments"])')]
    expect(parts.map((part) => part.style.width)).toEqual(['70%', '30%'])
  })

  it('the bar is hidden from a screen reader; the legend is its text', () => {
    expect(draw({ segments }).querySelector('[class*="track"]')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('without segments the antd Progress is drawn, and no legend', () => {
    const container = draw({ percent: 60 })
    expect(container.querySelector('.ant-progress')).not.toBeNull()
    expect(container.querySelector('li')).toBeNull()
  })
})
