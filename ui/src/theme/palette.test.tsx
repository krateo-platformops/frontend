// @vitest-environment jsdom
/**
 * The ONE reading of the colour mode. Everything that paints outside CSS — getColorCode's inline
 * styles, the chart palette, the dependency graph's canvas — resolves the mode through
 * `activeThemeMode`, so no two of them can disagree about which mode is on. What it reads, that
 * the readers follow it, and that the move onto it changed no colour.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { graphPalette } from '../components/DependencyGraph/graphConfig'
import colorVocabulary from '../schemas/color.schema.json'

import { getChartCatPalette } from './chart-utils'
import { activeThemeMode, getColorCode, resolveTextColor, themeColors, useDocumentThemeMode } from './palette'
import { color, colorDark } from './tokens'

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.theme
})

describe('activeThemeMode — data-theme on <html>, as ThemeModeProvider sets it', () => {
  it.each([
    ['dark', 'dark'],
    ['light', 'light'],
    ['Dark', 'light'],
    ['dim', 'light'],
  ])('data-theme=%j is %s', (attribute, mode) => {
    document.documentElement.dataset.theme = attribute
    expect(activeThemeMode()).toBe(mode)
  })

  it('no attribute is light', () => {
    expect(activeThemeMode()).toBe('light')
  })
})

describe('the readers agree, and no colour moved', () => {
  it.each(['light', 'dark'] as const)('%s: getColorCode, the graph palette and the chart palette all resolve this mode', (mode) => {
    document.documentElement.dataset.theme = mode
    const tokens = mode === 'dark' ? colorDark : color
    expect(themeColors(activeThemeMode())).toBe(tokens)
    for (const name of Object.keys(color)) {
      expect(getColorCode(name)).toBe(tokens[name as keyof typeof color])
    }
    expect(getColorCode(undefined)).toBe(tokens.dark)
    expect(graphPalette(activeThemeMode())).toEqual({ edge: tokens.faint, label: tokens.gray, labelBackground: tokens.panelbg })
    expect(getChartCatPalette()[0]).toBe(tokens.blue)
  })
})

describe('getColorCode — a name the palette lacks is gray, said once, never near-black', () => {
  it.each(['light', 'dark'] as const)('%s: an unknown name draws gray and warns once per name', (mode) => {
    document.documentElement.dataset.theme = mode
    const tokens = mode === 'dark' ? colorDark : color
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const name = `blu-${mode}`
    expect(getColorCode(name)).toBe(tokens.gray)
    expect(getColorCode(name)).toBe(tokens.gray)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain(name)
    warn.mockRestore()
  })

  it('every name of the shared vocabulary is a palette key, so none of them falls to gray', () => {
    for (const name of colorVocabulary.enum) {
      expect(Object.keys(color)).toContain(name)
    }
  })

  it('chart series 01 is the vocabulary\'s `blue` in both modes, so a colorMap naming it agrees', () => {
    document.documentElement.dataset.theme = 'dark'
    expect(getChartCatPalette()[0]).toBe(colorDark.blue)
    document.documentElement.dataset.theme = 'light'
    expect(getChartCatPalette()[0]).toBe(color.blue)
  })
})

describe('useDocumentThemeMode — the mode as a value a canvas re-renders on', () => {
  it('follows a data-theme flip without a provider', async () => {
    const Mode = () => <output>{`mode ${useDocumentThemeMode()}`}</output>
    render(<Mode />)
    expect(screen.getByText('mode light')).toBeTruthy()
    act(() => {
      document.documentElement.dataset.theme = 'dark'
    })
    expect(await screen.findByText('mode dark')).toBeTruthy()
  })
})

describe('resolveTextColor — a CR text colour, by palette name or as written', () => {
  it('resolves a palette name for the active mode, not as the CSS keyword', () => {
    expect(resolveTextColor('gray')).toBe(color.gray)
    document.documentElement.dataset.theme = 'dark'
    expect(resolveTextColor('gray')).toBe(colorDark.gray)
    expect(resolveTextColor('primary')).toBe(colorDark.primary)
  })

  it('passes anything else through, and no value stays no colour (never near-black)', () => {
    expect(resolveTextColor('#8c8c8c')).toBe('#8c8c8c')
    expect(resolveTextColor('var(--gray-color)')).toBe('var(--gray-color)')
    expect(resolveTextColor(undefined)).toBeUndefined()
    expect(resolveTextColor('')).toBeUndefined()
  })
})
