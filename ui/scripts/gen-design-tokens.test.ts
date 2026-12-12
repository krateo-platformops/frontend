import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { color, colorDark, getAntdTheme, navGradient, textPx } from '../src/theme/tokens'

import { buildTokens, OUTPUT, render } from './gen-design-tokens'

type Tokens = {
  antd: { dark: { algorithm: string[]; token: Record<string, unknown> }; light: { algorithm: string[]; token: Record<string, unknown> } }
  color: Record<string, string>
  colorDark: Record<string, string>
  navBand: { dark: unknown; light: unknown }
  schemaVersion: number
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
