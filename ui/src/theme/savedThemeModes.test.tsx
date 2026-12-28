// @vitest-environment jsdom
/**
 * A saved page, card, border or text colour is made for one side, light or dark, and applies only in the mode of that side: in the other
 * mode the portal's own set applies. The main colour, the font and the size apply in both. Checked on what is really applied (the custom
 * properties on `:root` and the antd token), for saved sets in both modes: every text reads at AA on the page, the card and the table head.
 */
import { cleanup, render } from '@testing-library/react'
import { theme as antdTheme } from 'antd'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../context/ThemeModeContext'
import type { WidgetProps } from '../types/Widget'
import Theme, { type ThemeWidgetData } from '../widgets/Theme/Theme'
import { resolveTheme } from '../widgets/ThemePreview/themeDefaults'

import { contrastRatio, opaqueOver } from './contrast'
import { getAntdTheme } from './themeSeeds'
import { color, colorDark, type ThemeMode } from './tokens'

const INSTALLER = { colorBgLayout: '#fff6e5', colorPrimary: '#0b7a3b', fontSize: 15 }
const LIGHT = { colorBgContainer: '#fffdf7', colorBgLayout: '#fff6e5', colorBorder: '#e6d8b8', colorText: '#2b2410' }
const DARK = { colorBgContainer: '#16202a', colorBgLayout: '#0f161d', colorBorder: '#34444f', colorText: '#e8eef2' }

const SETS: Array<[string, Record<string, unknown>]> = [
  ['the saved set of the report (light page, main colour, size)', INSTALLER],
  ['only a light page', { colorBgLayout: LIGHT.colorBgLayout }],
  ['a light page and card', { colorBgContainer: LIGHT.colorBgContainer, colorBgLayout: LIGHT.colorBgLayout }],
  ['all four light', LIGHT],
  ['all four dark', DARK],
  ['only a dark text', { colorText: LIGHT.colorText }],
  ['only a light text', { colorText: DARK.colorText }],
  ['a light page with a dark card', { colorBgContainer: DARK.colorBgContainer, colorBgLayout: LIGHT.colorBgLayout }],
]

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('style')
  localStorage.clear()
})

const mountData = (widgetData: Record<string, unknown>, mode: ThemeMode) => {
  localStorage.setItem('krateo-theme-mode', mode)
  render(<ThemeModeProvider><Theme {...({ widgetData } as unknown as WidgetProps<ThemeWidgetData>)} /></ThemeModeProvider>)
}
const mount = (token: Record<string, unknown>, mode: ThemeMode) => { mountData({ token }, mode) }
const cssVar = (name: string) => document.documentElement.style.getPropertyValue(name).trim()
const ratio = (ink: string, ground: string) => contrastRatio(opaqueOver(ink, ground), ground)

/** The pairs that read below AA; a list, so a red run names each one. */
const below = (inks: Record<string, string>, grounds: Record<string, string>) => Object.entries(inks).flatMap(([ink, value]) =>
  Object.entries(grounds).filter(([, ground]) => ratio(value, ground) < 4.5).map(([where, ground]) => `${ink} ${value} on ${where} ${ground}: ${ratio(value, ground).toFixed(2)}`))

describe.each(['light', 'dark'] as const)('a saved Theme in %s mode', (mode) => {
  it.each(SETS)('%s: every text reads on its ground', (_name, token) => {
    mount(token, mode)
    const css = below(
      { muted: cssVar('--faint-color'), secondary: cssVar('--gray-color'), text: cssVar('--text-color') },
      { card: cssVar('--panelbg-color'), page: cssVar('--background-color'), 'table head': cssVar('--lightgray-color') },
    )
    const antd = antdTheme.getDesignToken(getAntdTheme(mode, token))
    const inAntd = below(
      { heading: antd.colorTextHeading, link: antd.colorLink, secondary: antd.colorTextSecondary, text: antd.colorText },
      { card: antd.colorBgContainer, page: antd.colorBgLayout },
    )
    expect([...css, ...inAntd]).toEqual([])
  })

  it('a colour of the other side is not applied, one of this side is, and the main colour and size are applied in both', () => {
    mount({ ...LIGHT, colorPrimary: '#0b7a3b', fontSize: 16 }, mode)
    const stock = mode === 'dark' ? colorDark : color
    expect([cssVar('--background-color'), cssVar('--panelbg-color'), cssVar('--text-color')])
      .toEqual(mode === 'dark' ? [stock.background, stock.panelbg, stock.text] : [LIGHT.colorBgLayout, LIGHT.colorBgContainer, LIGHT.colorText])
    const antd = antdTheme.getDesignToken(getAntdTheme(mode, { ...LIGHT, colorPrimary: '#0b7a3b', fontSize: 16 }))
    expect(antd.fontSize).not.toBe(antdTheme.getDesignToken(getAntdTheme(mode)).fontSize)
    expect(antd.colorPrimary).not.toBe(antdTheme.getDesignToken(getAntdTheme(mode)).colorPrimary)
  })

  it('the preview of Settings, Theme draws what the page draws', () => {
    const saved = { colorBgLayout: LIGHT.colorBgLayout, colorText: LIGHT.colorText }
    mount(saved, mode)
    const { theme } = resolveTheme({ 'token.colorBgLayout': saved.colorBgLayout, 'token.colorText': saved.colorText }, mode)
    expect([theme.colorBgLayout, theme.colorText].map((one) => one.toLowerCase())).toEqual([cssVar('--background-color'), cssVar('--text-color')].map((one) => one.toLowerCase()))
  })
})

describe.each(['light', 'dark'] as const)('the main colour as text, and the selected menu row (%s)', (mode) => {
  const GREEN = '#0b7a3b'
  const PEACH = '#ffd9a0'

  it('a tab and a button written in the main colour read on the page and the card; a filled button keeps the saved colour', () => {
    const config = getAntdTheme(mode, { colorPrimary: GREEN })
    const ground = mode === 'dark' ? [colorDark.background, colorDark.panelbg] : [color.background, color.panelbg]
    const inks = [config.components?.Tabs?.itemSelectedColor, config.components?.Tabs?.itemHoverColor, config.components?.Button?.defaultHoverColor, config.components?.Menu?.itemSelectedColor]
    for (const ink of inks) {
      expect(Math.min(...ground.map((one) => ratio(ink!, one)))).toBeGreaterThanOrEqual(4.5)
    }
    expect(antdTheme.getDesignToken(config).colorPrimary.toLowerCase()).toBe(antdTheme.getDesignToken({ ...config, components: {} }).colorPrimary.toLowerCase())
    mount({ colorPrimary: GREEN }, mode)
    expect(Math.min(...ground.map((one) => ratio(cssVar('--krateo-color-text-brand'), one)))).toBeGreaterThanOrEqual(4.5)
    expect(cssVar('--primary-color')).toBe(GREEN)
  })

  it('a saved selected background without a saved text gets one that reads; the rest of the rail keeps its ink', () => {
    mountData({ custom: { menu: { itemSelectedBg: PEACH } } }, mode)
    expect(ratio(cssVar('--krateo-nav-item-selected'), PEACH)).toBeGreaterThanOrEqual(4.5)
    expect(cssVar('--krateo-nav-item-active').toLowerCase()).toBe('#ffffff')
    const { theme } = resolveTheme({ 'custom.menu.itemSelectedBg': PEACH }, mode)
    expect(theme.itemSelectedColor).toBe(cssVar('--krateo-nav-item-selected'))
  })

  it('a saved background and a saved text stay as saved', () => {
    mountData({ custom: { menu: { itemSelectedBg: PEACH, itemSelectedColor: '#ffffff' } } }, mode)
    expect(cssVar('--krateo-nav-item-selected')).toBe('#ffffff')
    expect(resolveTheme({ 'custom.menu.itemSelectedBg': PEACH, 'custom.menu.itemSelectedColor': '#ffffff' }, mode).theme.itemSelectedColor).toBe('#ffffff')
  })
})

describe.each(['light', 'dark'] as const)('mid tones, measured only (%s)', (mode) => {
  it.each(['#808080', '#b0a080', '#5a7a9a'])('%s as page and card', (mid) => {
    mount({ colorBgContainer: mid, colorBgLayout: mid }, mode)
    const applied = cssVar('--background-color').toLowerCase() === mid
    const pairs = [['text', '--text-color'], ['secondary', '--gray-color'], ['muted', '--faint-color']].flatMap(([name, variable]) =>
      [['page', '--background-color'], ['card', '--panelbg-color']].map(([where, ground]) => ({ name: `${name} on ${where}`, value: ratio(cssVar(variable), cssVar(ground)) })))
    const [worst] = pairs.sort((first, second) => first.value - second.value)
    process.stdout.write(`MID ${mode} ${mid} applied=${applied} worst=${worst.value.toFixed(2)} (${worst.name})\n`)
    expect(worst.value).toBeGreaterThan(0)
  })
})
