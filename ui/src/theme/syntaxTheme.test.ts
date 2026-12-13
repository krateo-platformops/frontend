/**
 * The code highlighter is drawn from the palette, in both modes, and every role clears AA on every
 * ground a code block sits on. Before, react-syntax-highlighter's own lightfair / atom-one-dark
 * palettes were used: light blue values and #444 line numbers failed axe on the manifest viewer
 * (11 nodes), and none of it followed `color` / `colorDark`.
 */
import { describe, expect, it } from 'vitest'

import { contrastRatio } from './contrast'
import { syntaxRoleColors, syntaxTheme, type SyntaxRole } from './syntaxTheme'
import { color, colorDark } from './tokens'

const GROUNDS = {
  dark: { elevated: colorDark.light, page: colorDark.background, panel: colorDark.panelbg },
  light: { elevated: color.light, page: color.background, panel: color.panelbg },
} as const
const PALETTE = { dark: colorDark, light: color } as const
const ROLES: SyntaxRole[] = ['attr', 'comment', 'literal', 'plain', 'punctuation', 'string']

describe('syntax theme', () => {
  (['light', 'dark'] as const).forEach((mode) => {
    const roles = syntaxRoleColors(mode)
    const palette = Object.values(PALETTE[mode])

    ROLES.forEach((role) => {
      it(`${mode}: ${role} is a palette colour`, () => {
        expect(palette).toContain(roles[role])
      })

      Object.entries(GROUNDS[mode]).forEach(([ground, hex]) => {
        it(`${mode}: ${role} on the ${ground} passes AA >= 4.5:1`, () => {
          const ratio = contrastRatio(roles[role], hex)
          expect(ratio, `${roles[role]} on ${hex} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        })
      })
    })

    it(`${mode}: every colour the theme paints is one of the roles`, () => {
      const painted = Object.values(syntaxTheme(mode)).map((style) => style.color).filter(Boolean)
      painted.forEach((hex) => expect(Object.values(roles)).toContain(hex))
    })
  })
})
