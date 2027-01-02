/**
 * What each saved Theme value changes in the antd theme, ONE value at a time against the stock object (S8 follow-up): a value that was not
 * saved changes nothing (a platform with only a primary saved keeps every other colour exactly as it was), and a saved value replaces only
 * what depends on it. A value that is not usable (not a colour, not a number) leaves the stock theme as it is, the object itself.
 */
import { theme as antdTheme } from 'antd'
import { describe, expect, it } from 'vitest'

import { getAntdTheme, themeSeedTokens, usableThemeSeeds, type ThemeSeeds } from './themeSeeds'
import type { ThemeMode } from './tokens'

const MODES: ThemeMode[] = ['light', 'dark']

/** Every path (`token.colorText`, `components.Table.headerBg`) whose value differs between two themes, a removed or an added one included. */
const changes = (before: unknown, after: unknown, path = ''): string[] => {
  const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
  if (isObject(before) && isObject(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => changes(before[key], after[key], path ? `${path}.${key}` : key))
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [path]
}
const diff = (mode: ThemeMode, seeds: ThemeSeeds) => changes(getAntdTheme(mode), getAntdTheme(mode, seeds)).sort()

/** A saved colour is used only in the mode of its side (seedsForMode): each mode is given one of its own. */
const sided = (mode: ThemeMode, light: string, dark: string) => (mode === 'dark' ? dark : light)

const ONLY: Record<string, { seeds: (mode: ThemeMode) => ThemeSeeds; paths: (mode: ThemeMode) => string[] }> = {
  colorBgContainer: {
    paths: (mode) => ['components.Checkbox.colorBorder', 'components.DatePicker.colorBorder', 'components.Input.colorBorder', 'components.InputNumber.colorBorder', 'components.Select.colorBorder', 'components.Layout.headerBg', 'components.Layout.siderBg', 'components.Radio.colorBorder', 'components.Table.headerColor', 'token.colorTextDescription', 'token.colorTextPlaceholder', 'token.colorTextQuaternary', 'token.colorTextSecondary', 'token.colorTextTertiary', 'components.Segmented.trackBg', 'components.Table.headerBg', 'components.Table.rowHoverBg', 'token.colorBgContainer', 'token.colorBgElevated', ...(mode === 'dark' ? ['components.Tooltip'] : [])],
    seeds: (mode) => ({ colorBgContainer: sided(mode, '#fffdf7', '#16202a') }),
  },
  colorBgLayout: { paths: () => ['components.Layout.bodyBg', 'token.colorBgLayout'], seeds: (mode) => ({ colorBgLayout: sided(mode, '#fff6e5', '#0f161d') }) },
  colorBorder: {
    paths: (mode) => ['components.Splitter.colorFill', 'components.Table.borderColor', 'components.Timeline.tailColor', ...(mode === 'dark' ? ['components.Segmented.itemSelectedBg'] : []), 'token.colorBorder', 'token.colorBorderSecondary'],
    seeds: (mode) => ({ colorBorder: sided(mode, '#e6d8b8', '#34444f') }),
  },
  colorText: {
    paths: (mode) => ['components.Checkbox.colorBorder', 'components.DatePicker.colorBorder', 'components.Input.colorBorder', 'components.InputNumber.colorBorder', 'components.Select.colorBorder', 'components.Radio.colorBorder', 'components.Segmented.trackBg', 'components.Table.headerBg', 'components.Table.rowHoverBg', 'components.Table.headerColor', 'token.colorText', 'token.colorTextBase', 'token.colorTextDescription', 'token.colorTextPlaceholder', 'token.colorTextQuaternary', 'token.colorTextSecondary', 'token.colorTextTertiary', ...(mode === 'dark' ? ['components.Tooltip'] : [])],
    seeds: (mode) => ({ colorText: sided(mode, '#2b2410', '#e8eef2') }),
  },
  fontFamily: { paths: () => ['token.fontFamily'], seeds: () => ({ fontFamily: '"Helvetica Neue", Arial, sans-serif' }) },
}

describe.each(MODES)('a saved Theme value, alone (%s)', (mode) => {
  it('fontSize changes only the algorithm and the component sizes, never a colour and never the seed', () => {
    const paths = diff(mode, { fontSize: 18 })
    expect(paths).toContain('algorithm')
    expect(paths.filter((path) => path !== 'algorithm' && !/^components\.[A-Za-z]+\.[A-Za-z]*([Ff]ontSize|Size)[A-Za-z0-9]*$/.test(path))).toEqual([])
  })

  it.each(Object.keys(ONLY))('%s changes only what depends on it', (name) => {
    expect(diff(mode, ONLY[name].seeds(mode))).toEqual(ONLY[name].paths(mode).sort())
  })

  it('the primary alone is the primary alone: nothing about the page, the card, the border, the text or the font moves', () => {
    const paths = diff(mode, { colorPrimary: '#E4572E' })
    expect(paths.length).toBeGreaterThan(0)
    expect(paths.filter((path) => /colorBg|colorBorder|colorText(?!LightSolid)|fontFamily|fontSize|Layout|Table|Splitter|Timeline|Segmented/.test(path))).toEqual([])
    // and it is what the string form always gave
    expect(getAntdTheme(mode, { colorPrimary: '#E4572E' })).toEqual(getAntdTheme(mode, '#E4572E'))
  })

  it('the antd size the algorithm derives follows the ratio: 18 gives 14, 20 gives 16, and the saved size is not a seed (compact would shrink it)', () => {
    const derived = (size: number) => antdTheme.getDesignToken(getAntdTheme(mode, { fontSize: size })).fontSize
    expect([derived(18), derived(20)]).toEqual([14, 16])
    expect(antdTheme.getDesignToken(getAntdTheme(mode) as never).fontSize).toBe(12)
  })

  it('a saved value keeps the text tiers of a value that was not saved (a page background alone leaves every text token as it was)', () => {
    const stock = getAntdTheme(mode).token!
    const themed = getAntdTheme(mode, { colorBgLayout: sided(mode, '#fff6e5', '#0f161d') }).token!
    for (const key of ['colorTextBase', 'colorTextSecondary', 'colorTextTertiary', 'colorTextQuaternary', 'colorTextPlaceholder', 'colorTextDescription', 'colorBorderSecondary', 'colorBgElevated'] as const) {
      expect(themed[key], key).toBe(stock[key])
    }
  })

  it('all seven together replace the union of what each replaces', () => {
    const all: ThemeSeeds = { colorBgContainer: sided(mode, '#fffdf7', '#16202a'), colorBgLayout: sided(mode, '#fff6e5', '#0f161d'), colorBorder: sided(mode, '#e6d8b8', '#34444f'), colorPrimary: '#3db8a8', colorText: sided(mode, '#2b2410', '#e8eef2'), fontFamily: 'Georgia, serif', fontSize: 18 }
    const token = getAntdTheme(mode, all).token!
    expect([token.colorBgContainer, token.colorBgLayout, token.colorBorder, token.colorPrimary, token.colorText, token.fontFamily])
      .toEqual([all.colorBgContainer, all.colorBgLayout, all.colorBorder, '#3db8a8', all.colorText, 'Georgia, serif'])
  })

  it.each([
    ['not a colour', { colorBgContainer: 'rgb(1,2)', colorBgLayout: 'tomato', colorBorder: '#12', colorPrimary: 'blue', colorText: 'not a colour' }],
    ['not a number', { fontSize: Number.NaN }],
    ['zero', { fontSize: 0 }],
    ['negative', { fontSize: -3 }],
    ['an empty family', { fontFamily: '   ' }],
    ['nothing', {}],
  ])('a value that is %s leaves the stock theme, the object itself', (_label, seeds) => {
    expect(getAntdTheme(mode, seeds)).toBe(getAntdTheme(mode))
  })

  it('an unusable value beside a usable one is left out, the usable one applies', () => {
    const token = getAntdTheme(mode, { colorBgLayout: sided(mode, '#fff6e5', '#0f161d'), colorText: 'not a colour', fontSize: -1 }).token!
    expect(token.colorBgLayout).toBe(sided(mode, '#fff6e5', '#0f161d'))
    expect(token.colorText).toBe(getAntdTheme(mode).token!.colorText)
    expect(getAntdTheme(mode, { fontSize: -1 })).toBe(getAntdTheme(mode))
  })
})

describe('the mapping the preview and the page share', () => {
  it('maps exactly the values given, and adds no key for one that is not', () => {
    expect(themeSeedTokens({ colorText: '#111111', fontSize: 15 })).toEqual({ colorText: '#111111', fontSize: 15 })
    expect(themeSeedTokens({})).toEqual({})
  })
  it('usableThemeSeeds reads the saved token as the form wrote it (a size may arrive as text)', () => {
    expect(usableThemeSeeds({ colorBgLayout: ' #0f161d ', fontFamily: 'Georgia', fontSize: '14' })).toEqual({ colorBgLayout: '#0f161d', fontFamily: 'Georgia', fontSize: 14 })
    expect(usableThemeSeeds(undefined)).toBeUndefined()
    expect(usableThemeSeeds({ colorText: 'x' })).toBeUndefined()
  })
})
