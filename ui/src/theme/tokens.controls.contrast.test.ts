/**
 * Contrast pins for the dark danger text (audit #12) and the Checkbox / Radio border (audit #25).
 * Split from tokens.contrast.test.ts, which is at the file-length limit.
 */
import { theme as antdTheme } from 'antd'
import { describe, expect, it } from 'vitest'

import { contrastRatio, opaqueOver, tintOf } from './contrast'
import { KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT, color, colorDark, darkTheme, lightTheme } from './tokens'

const sixDigit = (hex: string): string => (hex.length === 4 ? `#${[...hex.slice(1)].map((digit) => digit + digit).join('')}` : hex)

/**
 * Danger text in dark (audit #12). antd's dark algorithm paints `colorError` from the seed, and the
 * stock seed #F84C4C came out #D64444: 4.32:1 on the panel and 3.88:1 on a danger Tag's tint. A
 * danger button's label, an error Tag and an error Statistic all draw that token as text.
 */
describe('Danger text — WCAG AA as antd paints it, in both modes (audit #12)', () => {
  const themes = { dark: darkTheme, light: lightTheme } as const
  const palettes = { dark: colorDark, light: color } as const

  ;(['light', 'dark'] as const).forEach((mode) => {
    const emitted = antdTheme.getDesignToken(themes[mode]) as unknown as Record<string, string>
    const surfaces: [string, string][] = [
      ['the panel', palettes[mode].panelbg],
      ['the page ground', palettes[mode].background],
      ['an elevated surface', palettes[mode].light],
      ['a danger Tag\'s tint (colorErrorBg)', opaqueOver(emitted.colorErrorBg, palettes[mode].panelbg)],
    ]
    ;(['colorError', 'colorErrorText'] as const).forEach((token) => {
      surfaces.forEach(([name, surface]) => {
        it(`${mode}: ${token} (${sixDigit(emitted[token])}) on ${name} passes AA >= 4.5:1`, () => {
          const ratio = contrastRatio(sixDigit(emitted[token]), sixDigit(surface))
          expect(ratio, `${mode} ${token} ${emitted[token]} on ${surface} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        })
      })
    })
  })
})

describe('Danger ink as a Tag label, dark (audit #12)', () => {
  // A Table cell's tag tints at 14% over the elevated surface: #F84C4C measured 4.35:1 there.
  (['error', 'red'] as const).forEach((name) => {
    [['panel', colorDark.panelbg], ['elevated', colorDark.light], ['page', colorDark.background]].forEach(([ground, hex]) => {
      it(`dark: \`${name}\` on a 14% tint over the ${ground} passes AA >= 4.5:1`, () => {
        const tint = tintOf(colorDark[name], 0.14, hex)
        const ratio = contrastRatio(colorDark[name], tint)
        expect(ratio, `${colorDark[name]} on ${tint} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
      })
    })
  })
})

/**
 * An unticked Checkbox or Radio is drawn by its border alone, so the border is the control's visible
 * boundary (WCAG 1.4.11, >= 3:1). It was `colorBorder`, the card hairline: 1.28:1 on white (audit #25).
 * A field at rest (Input, InputNumber, Select, DatePicker) is found by its frame in the same way.
 */
describe('Checkbox, Radio and field borders — WCAG 1.4.11 >= 3:1 on every surface a control sits on (audit #25)', () => {
  const themes = { dark: darkTheme, light: lightTheme } as const
  const palettes = { dark: colorDark, light: color } as const
  const semantic = { dark: KRATEO_SEMANTIC_DARK, light: KRATEO_SEMANTIC_LIGHT } as const

  ;(['light', 'dark'] as const).forEach((mode) => {
    const palette = palettes[mode]
    ;(['Checkbox', 'DatePicker', 'Input', 'InputNumber', 'Radio', 'Select'] as const).forEach((component) => {
      it(`${mode}: ${component} takes the control-border token`, () => {
        expect(themes[mode].components?.[component]?.colorBorder).toBe(semantic[mode]['color-border-control'])
      })
    })
    ;[['the panel', palette.panelbg], ['the page ground', palette.background], ['an elevated surface', palette.light]].forEach(([name, surface]) => {
      it(`${mode}: the control border on ${name} is >= 3:1`, () => {
        const ratio = contrastRatio(semantic[mode]['color-border-control'], surface)
        expect(ratio, `${mode} ${semantic[mode]['color-border-control']} on ${surface} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
      })
    })
  })

  it('the card hairline `colorBorder` FAILS 3:1 on white (documents why the token is separate)', () => {
    expect(contrastRatio(color.border, color.panelbg)).toBeLessThan(3)
  })
})
