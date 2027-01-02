/**
 * The repair's second round: the text tiers are derived (and asserted), the saved size scales every size, saving exactly the portal's own
 * values changes nothing, and a menu on a sidebar the Theme painted is readable. A pair of two SAVED values is not asserted here.
 */
import { describe, expect, it } from 'vitest'

import { contrastRatio, opaqueOver } from './contrast'
import { scaleSize } from './themeFontScale'
import { deriveNeutrals, EDGED_CONTROLS, readableNav, tierOf } from './themeNeutrals'
import { getAntdTheme, savedBeyondStock, type ThemeSeeds } from './themeSeeds'
import { color, colorDark, typography, type ThemeMode } from './tokens'

const MODES: ThemeMode[] = ['light', 'dark']
const EXAMPLE: ThemeSeeds = { colorBgContainer: '#16202a', colorBgLayout: '#0f161d', colorBorder: '#34444f', colorPrimary: '#3db8a8', colorText: '#e8eef2', fontFamily: '"Helvetica Neue", Arial, sans-serif', fontSize: 14 }
const LIGHT_SET: ThemeSeeds = { colorBgContainer: '#ffffff', colorBgLayout: '#eef2f5', colorBorder: '#d5dde3', colorText: '#1b2a33' }

describe('the text tiers', () => {
  it.each([['dark', EXAMPLE], ['light', LIGHT_SET], ['light', { colorBgContainer: '#fdf6e3', colorText: '#2b2b2b' }], ['dark', { colorText: '#dddddd' }]] as Array<[ThemeMode, ThemeSeeds]>)(
    'every tier is at least 4.5:1 on the card, the page and the table header (%s, %#)', (mode, seeds) => {
      const neutrals = deriveNeutrals(mode, seeds)!
      const palette = mode === 'dark' ? colorDark : color
      const card = opaqueOver(seeds.colorBgContainer ?? palette.panelbg, '#FFFFFF')
      const page = opaqueOver(seeds.colorBgLayout ?? palette.background, '#FFFFFF')
      const header = neutrals.css['--lightgray-color']
      ;['--gray-color', '--faint-color'].forEach((name) => {
        [card, page, header].forEach((ground) => expect(contrastRatio(neutrals.css[name], ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5))
      })
      expect(neutrals.token.colorTextPlaceholder).toBe(neutrals.css['--faint-color'])
      expect(neutrals.token.colorTextSecondary).toBe(neutrals.css['--gray-color'])
    })

  it('the secondary tier is stronger than the muted one', () => {
    MODES.forEach((mode) => {
      const neutrals = deriveNeutrals(mode, mode === 'dark' ? EXAMPLE : LIGHT_SET)!
      const card = mode === 'dark' ? EXAMPLE.colorBgContainer! : LIGHT_SET.colorBgContainer!
      expect(contrastRatio(neutrals.css['--gray-color'], card)).toBeGreaterThanOrEqual(contrastRatio(neutrals.css['--faint-color'], card))
    })
  })

  it('a saved text that is itself under 4.5:1 on the card is used as it is, never weaker', () => {
    expect(tierOf('#9aa5ad', ['#ffffff'], 4.5)).toBe('#9aa5ad')
  })

  it('a tier is never stronger than the saved text', () => {
    const neutrals = deriveNeutrals('light', LIGHT_SET)!
    expect(contrastRatio(neutrals.css['--gray-color'], '#ffffff')).toBeLessThanOrEqual(contrastRatio(LIGHT_SET.colorText!, '#ffffff'))
  })

  it('no text saved: the tiers stay the stock ones', () => {
    expect(deriveNeutrals('light', { colorBgLayout: '#eef2f5' })).toBeUndefined()
    expect(deriveNeutrals('light', { colorBorder: '#d5dde3' })!.token).toEqual({})
  })
})

describe('a field or a tick box is found by its edge: 3:1 on the card and on the page (WCAG 1.4.11)', () => {
  it.each([
    ['light', LIGHT_SET, 'every colour saved'],
    ['dark', EXAMPLE, 'every colour saved'],
    ['light', { colorText: '#2b2410' }, 'the text alone'],
    ['dark', { colorText: '#dddddd' }, 'the text alone'],
    ['light', { colorBgContainer: '#f4efe6' }, 'the card alone'],
    ['dark', { colorBgContainer: '#16202a' }, 'the card alone'],
    ['light', { colorBorder: '#e6d8b8' }, 'the border alone'],
    ['dark', { colorBorder: '#34444f' }, 'the border alone'],
    ['light', { colorBgLayout: '#c8c8c8' }, 'the page alone, too deep for the stock edge'],
    ['light', { colorBgLayout: '#c8c8c8', colorBorder: '#a0a0a0' }, 'that page and the border'],
    ['light', { colorPrimary: '#3db8a8' }, 'the primary alone'],
  ] as Array<[ThemeMode, ThemeSeeds, string]>)('%s, %j (%s)', (mode, seeds) => {
    const palette = mode === 'dark' ? colorDark : color
    const grounds = [opaqueOver(seeds.colorBgContainer ?? palette.panelbg, '#FFFFFF'), opaqueOver(seeds.colorBgLayout ?? palette.background, '#FFFFFF')]
    const components = getAntdTheme(mode, seeds).components as Record<string, { colorBorder?: string }>
    EDGED_CONTROLS.forEach((control) => {
      const edge = components[control].colorBorder
      expect(edge, `${control} has an edge of its own`).toBeDefined()
      grounds.forEach((ground) => expect(contrastRatio(edge!, ground), `${control}: ${edge} on ${ground}`).toBeGreaterThanOrEqual(3))
    })
  })
})

describe('the font size is the size of running text', () => {
  it('15 is today, 14 is body 14 and tables 12, 18 is body 18, tables 14, labels 16', () => {
    expect([scaleSize(15, 15), scaleSize(12, 15), scaleSize(13, 15)]).toEqual([15, 12, 13])
    expect([scaleSize(15, 14), scaleSize(12, 14)]).toEqual([14, 12])
    expect([scaleSize(15, 18), scaleSize(12, 18), scaleSize(13, 18), scaleSize(14, 18)]).toEqual([18, 14, 16, 17])
  })
  it('never under 12 unless the stock size is', () => {
    expect(scaleSize(12, 10)).toBe(12)
    expect(scaleSize(10, 10)).toBe(10)
    expect(scaleSize(13, 12)).toBe(12)
  })
})

describe.each(MODES)('saving exactly the portal\'s own values changes nothing (%s)', (mode) => {
  const palette = mode === 'dark' ? colorDark : color
  const stock: ThemeSeeds = { colorBgContainer: palette.panelbg, colorBgLayout: palette.background, colorBorder: palette.border, colorPrimary: palette.primary, colorText: palette.text, fontFamily: typography.family, fontSize: 15 }
  it('all seven give the stock object', () => {
    expect(savedBeyondStock(mode, stock)).toBeUndefined()
    expect(getAntdTheme(mode, stock)).toBe(getAntdTheme(mode))
  })
  it('one that differs is kept alone', () => {
    expect(savedBeyondStock(mode, { ...stock, fontSize: 16 })).toEqual({ fontSize: 16 })
  })
})

describe('the menu on a sidebar the Theme painted', () => {
  const ends = (...values: string[]) => values
  it.each([['#ffffff'], ['#16202a'], ['#0b3a44', '#08181e'], ['#f4f1ea', '#dcd6c8']])('the missing colours read at 4.5:1 on %s', (...sidebar) => {
    const filled = readableNav(ends(...sidebar).map((one) => one), ['item', 'hover', 'active', 'group'])
    Object.entries(filled).forEach(([name, value]) => {
      sidebar.forEach((ground) => expect(contrastRatio(opaqueOver(value, ground), ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5))
    })
  })
  it('a colour that is not missing is not returned', () => {
    expect(Object.keys(readableNav(['#ffffff'], ['item']))).toEqual(['--krateo-nav-item', '--menuitem-color'])
  })
})

describe('the tooltip under a saved dark theme', () => {
  const tooltip = (mode: ThemeMode, seeds: ThemeSeeds) => {
    const entries = deriveNeutrals(mode, seeds)?.components.filter(([component]) => component === 'Tooltip') ?? []
    return { ground: entries.find(([, name]) => name === 'colorBgSpotlight')?.[2], ink: entries.find(([, name]) => name === 'colorTextLightSolid')?.[2] }
  }
  it.each([[EXAMPLE], [{ colorBgContainer: '#1b1b1f', colorText: '#dddddd' }], [{ colorBgContainer: '#0b3a44', colorText: '#f4f1ea' }], [{ colorText: '#e8eef2' }]] as Array<[ThemeSeeds]>)(
    'follows the saved card and text, and its words read at 4.5:1 (%#)', (seeds) => {
      const { ground, ink } = tooltip('dark', seeds)
      expect(ground).toBeDefined()
      expect(ink).toBeDefined()
      expect(ground).not.toBe(colorDark.panelbg)
      expect(contrastRatio(ink!, ground!)).toBeGreaterThanOrEqual(4.5)
    })

  it('is a step off the saved card, so it stands off the page it floats over', () => {
    const { ground } = tooltip('dark', EXAMPLE)
    expect(ground).not.toBe(EXAMPLE.colorBgContainer)
  })

  it('a light theme and a theme with only a primary saved leave the tooltip as it was', () => {
    expect(tooltip('light', LIGHT_SET)).toEqual({ ground: undefined, ink: undefined })
    expect(deriveNeutrals('dark', { colorPrimary: '#3db8a8' })).toBeUndefined()
  })
})
