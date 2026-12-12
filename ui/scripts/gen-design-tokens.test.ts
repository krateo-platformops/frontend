import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { color, colorDark, getAntdTheme, KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT, layout, navGradient, textPx } from '../src/theme/tokens'

import { buildTokens, OUTPUT, render } from './gen-design-tokens'

type Tokens = {
  antd: { dark: { algorithm: string[]; token: Record<string, unknown> }; light: { algorithm: string[]; token: Record<string, unknown> } }
  color: Record<string, string>
  colorDark: Record<string, string>
  layout: { headerHeight: number; headerIconSize: number }
  navBand: { dark: unknown; light: unknown }
  schemaVersion: number
  semantic: { dark: Record<string, string>; light: Record<string, string> }
  source: string
  text: Record<string, string>
}

const built = (): Tokens => JSON.parse(render()) as Tokens

describe('design tokens file', () => {
  it('carries the tokens.ts values', () => {
    const tokens = built()
    expect(tokens.schemaVersion).toBe(1)
    expect(tokens.source).toBe('ui/src/theme/tokens.ts')
    expect(tokens.color.primary).toBe(color.primary)
    expect(tokens.colorDark.primary).toBe(colorDark.primary)
    expect(tokens.navBand).toEqual({ dark: navGradient('dark'), light: navGradient('light') })
    expect(Number.parseInt(tokens.text.h3, 10)).toBe(textPx('h3'))
    expect(tokens.antd.light.token.colorPrimary).toBe(getAntdTheme('light').token?.colorPrimary)
    expect(tokens.antd.dark.token.colorPrimary).toBe(getAntdTheme('dark').token?.colorPrimary)
  })

  it('carries the semantic colours of both modes, and the layout', () => {
    const tokens = built()
    expect(tokens.semantic.light['color-text-link-hover']).toBe('#7200B8')
    expect(tokens.semantic.dark['color-text-link-hover']).toBe('#E2C4FF')
    expect(tokens.semantic.light).toEqual(KRATEO_SEMANTIC_LIGHT)
    expect(tokens.semantic.dark).toEqual(KRATEO_SEMANTIC_DARK)
    expect(tokens.layout.headerHeight).toBe(layout.headerHeight)
    expect(tokens.layout).toEqual({ headerHeight: 64, headerIconSize: 36 })
  })

  it('writes the antd algorithms by name, not as dropped functions', () => {
    const tokens = built()
    expect(tokens.antd.light.algorithm).toEqual(['defaultAlgorithm', 'compactAlgorithm'])
    expect(tokens.antd.dark.algorithm).toEqual(['darkAlgorithm', 'compactAlgorithm'])
  })

  it('is deterministic', () => {
    expect(render()).toBe(render())
    expect(JSON.stringify(buildTokens())).toBe(JSON.stringify(buildTokens()))
  })

  it('keys are sorted', () => {
    const keys = Object.keys(built())
    expect(keys).toEqual([...keys].sort((left, right) => left.localeCompare(right, 'en')))
  })

  it('the committed file is the generator\'s output', () => {
    expect(readFileSync(OUTPUT, 'utf8')).toBe(render())
  })
})
