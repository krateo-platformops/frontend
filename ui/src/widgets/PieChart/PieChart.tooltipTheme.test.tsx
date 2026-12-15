// @vitest-environment jsdom
/**
 * The Pie's tooltip follows the theme: G2 draws it white with dark text whatever the mode (a white box on the dark
 * page), so the widget hands G2 the theme's surface and ink. The Pie is drawn to canvas, so the CSS it is given is read back.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { themeColors } from '../../theme/palette'

const { pieProps } = vi.hoisted(() => ({ pieProps: [] as Record<string, unknown>[] }))
vi.mock('@ant-design/plots', () => ({
  Pie: (props: Record<string, unknown>) => {
    pieProps.push(props)
    return null
  },
}))
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))

import PieChart from './PieChart'

afterEach(() => {
  cleanup()
  pieProps.length = 0
  delete document.documentElement.dataset.theme
})

const cssIn = (theme: 'dark' | 'light') => {
  document.documentElement.dataset.theme = theme
  render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'v', colorField: 'k', data: [{ k: 'a', v: 1 }] }} />)
  const { css } = (pieProps.at(-1)!.interaction as { tooltip: { css: Record<string, Record<string, string>> } }).tooltip
  cleanup()
  return css
}

describe('PieChart tooltip theme', () => {
  it('is the theme surface and text, in each mode, and not the same in both', () => {
    const dark = cssIn('dark')
    const light = cssIn('light')
    expect(dark['.g2-tooltip'].background).toBe(themeColors('dark').panelbg)
    expect(dark['.g2-tooltip'].color).toBe(themeColors('dark').text)
    expect(light['.g2-tooltip'].background).toBe(themeColors('light').panelbg)
    expect(dark['.g2-tooltip'].background).not.toBe(light['.g2-tooltip'].background)
    expect(dark['.g2-tooltip-list-item-name'].color).toBe(dark['.g2-tooltip'].color)
  })
})
