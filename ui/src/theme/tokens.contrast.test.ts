/**
 * WCAG AA contrast regression tests for the design tokens (T7) — Agentiko style (T11).
 *
 * The first block pins the primary's own pairs: the light primary (brand violet #9E00FF) under a
 * white label, the dark primary (the tint #C27AFF) failing under white and passing under dark ink —
 * the reason the dark Button flips `colorTextLightSolid`. The solid-primary block below pins what
 * antd actually PAINTS for a primary button, in every state: the label on the fill, and the fill
 * against the surfaces it sits on.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { theme as antdTheme } from 'antd'
import { describe, expect, it } from 'vitest'

import colorVocabulary from '../schemas/color.schema.json'

import { opaqueOver, tintOf } from './contrast'
import { ICON_CONTRAST_MIN, inkOnFill, ON_FILL_INKS, TAG_TINT_SHARE } from './palette'
import { sidebarNav } from './sidebarNav'
import { agentikoAntdTheme, agentikoBrand, color, colorDark, lightTheme, darkTheme } from './tokens'

// ---------------------------------------------------------------------------
// WCAG helpers
// ---------------------------------------------------------------------------

function sRGBToLinear(c8bit: number): number {
  const ch = c8bit / 255
  return ch <= 0.04045 ? ch / 12.92 : Math.pow((ch + 0.055) / 1.055, 2.4)
}

function relativeLuminance(hex: string): number {
  const rr = parseInt(hex.slice(1, 3), 16)
  const gg = parseInt(hex.slice(3, 5), 16)
  const bb = parseInt(hex.slice(5, 7), 16)
  return 0.2126 * sRGBToLinear(rr) + 0.7152 * sRGBToLinear(gg) + 0.0722 * sRGBToLinear(bb)
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1)
  const l2 = relativeLuminance(hex2)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Primary button — the primary\'s own label pairs', () => {
  it('light primary (brand violet) + white label passes AA ≥ 4.5:1', () => {
    const ratio = contrastRatio(color.primary, '#FFFFFF')
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  it('dark primary (the tint) + white label FAILS AA (documents the flip)', () => {
    const ratio = contrastRatio(colorDark.primary, '#FFFFFF')
    expect(ratio).toBeLessThan(4.5)
  })

  it('dark primary (the tint) + dark ink (surface) passes AA ≥ 4.5:1', () => {
    const ratio = contrastRatio(colorDark.primary, colorDark.panelbg)
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  it('lightTheme.components.Button does NOT override colorTextLightSolid (keeps white on the violet)', () => {
    const btn = lightTheme.components?.Button
    expect(btn?.colorTextLightSolid).toBeUndefined()
  })

  it('darkTheme.components.Button sets colorTextLightSolid = dark ink (surface #141414)', () => {
    const btn = darkTheme.components?.Button
    expect(btn?.colorTextLightSolid).toBe(colorDark.panelbg)
  })

  it('the two modes use different primaries (violet light vs tint dark)', () => {
    expect(colorDark.primary).not.toBe(color.primary)
    // The dark primary is the brighter tint (higher luminance) for visibility on the dark ground.
    expect(relativeLuminance(colorDark.primary)).toBeGreaterThan(relativeLuminance(color.primary))
  })
})

const indexCss = readFileSync(join(__dirname, '..', '..', 'index.css'), 'utf8')

const toRgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const toHex = (rgb: number[]): string => `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
/** antd writes white as `#fff`; the helpers above read six digits. */
const sixDigit = (hex: string): string => (hex.length === 4 ? `#${[...hex.slice(1)].map((digit) => digit + digit).join('')}` : hex)

/**
 * The SOLID primary button, as antd paints it (no stylesheet repaints it any more: ui/index.css's
 * 14% wash, which drew it at 1.21:1 / 1.29:1 against the panel, is gone). antd's solid primary
 * fills with `colorPrimary`, `colorPrimaryHover` and `colorPrimaryActive` and writes its label in
 * the Button's `primaryColor`, which defaults to `colorTextLightSolid` (antd/es/button/style). The
 * fills are read from `getDesignToken`, because antd's dark algorithm moves the seed before painting
 * (#C27AFF is painted #A86BDC); the label is the component's own token where the theme sets one.
 *
 * Each state must carry its label (AA, 4.5:1) and stand off the surface it sits on (WCAG 1.4.11,
 * 3:1): the panel and the page ground. The agent's surfaces nest their own antd theme
 * (AgentikoBrandScope), so a plain primary inside them is measured the same way.
 * visual/primaryButton.spec.ts reads the same pairs off a real browser.
 */
describe('Primary button — the solid antd paints, in every state', () => {
  const STATES = { active: 'colorPrimaryActive', hover: 'colorPrimaryHover', rest: 'colorPrimary' } as const
  const scopes = {
    'agent surface': (mode: 'light' | 'dark') => ({
      ...(mode === 'dark' ? darkTheme : lightTheme),
      components: { ...(mode === 'dark' ? darkTheme : lightTheme).components, ...agentikoAntdTheme(mode).components },
      token: { ...(mode === 'dark' ? darkTheme : lightTheme).token, ...agentikoAntdTheme(mode).token },
    }),
    portal: (mode: 'light' | 'dark') => (mode === 'dark' ? darkTheme : lightTheme),
  }
  const painted = (config: ReturnType<typeof scopes.portal>) => {
    const token = antdTheme.getDesignToken(config)
    const button = config.components?.Button
    const label = sixDigit(String(button?.primaryColor ?? button?.colorTextLightSolid ?? token.colorTextLightSolid))
    return { fill: (state: keyof typeof STATES) => sixDigit(String(token[STATES[state]])), label }
  }

  ;(['light', 'dark'] as const).forEach((mode) => {
    const palette = mode === 'dark' ? colorDark : color
    ;(Object.keys(scopes) as (keyof typeof scopes)[]).forEach((scope) => {
      const { fill, label } = painted(scopes[scope](mode))
      ;(Object.keys(STATES) as (keyof typeof STATES)[]).forEach((state) => {
        it(`${mode} · ${scope} · ${state}: the label on the fill passes AA >= 4.5:1`, () => {
          const ratio = contrastRatio(label, fill(state))
          expect(ratio, `${label} on ${fill(state)} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        })
        ;[['panel', palette.panelbg], ['page ground', palette.background]].forEach(([groundName, ground]) => {
          it(`${mode} · ${scope} · ${state}: the fill stands off the ${groundName} >= 3:1`, () => {
            const ratio = contrastRatio(fill(state), ground)
            expect(ratio, `${fill(state)} on ${ground} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
          })
        })
      })
    })
  })

  it('light: the hover is the brand\'s own step, because antd\'s derived #B429FF fails white (documents the override)', () => {
    expect(antdTheme.getDesignToken(lightTheme).colorPrimaryHover.toUpperCase()).toBe('#8700DB')
    const { colorPrimaryHover: _hover, ...seeds } = lightTheme.token ?? {}
    const derived = antdTheme.getDesignToken({ ...lightTheme, token: seeds }).colorPrimaryHover
    expect(contrastRatio('#FFFFFF', sixDigit(derived))).toBeLessThan(4.5)
  })

  it('dark: the pressed step is the brand\'s own, because antd\'s derived one fails the ink (documents the override)', () => {
    expect(antdTheme.getDesignToken(darkTheme).colorPrimaryActive.toUpperCase()).toBe('#B35CFF')
    const { colorPrimaryActive: _active, ...seeds } = darkTheme.token ?? {}
    const derived = antdTheme.getDesignToken({ ...darkTheme, token: seeds }).colorPrimaryActive
    expect(contrastRatio(colorDark.panelbg, sixDigit(derived))).toBeLessThan(4.5)
  })

  it('dark: white on the painted primary FAILS (documents the dark ink, in the portal and on agent surfaces)', () => {
    expect(contrastRatio('#FFFFFF', sixDigit(antdTheme.getDesignToken(darkTheme).colorPrimary))).toBeLessThan(4.5)
  })

  /**
   * The fill above is only what is drawn if no stylesheet repaints it. ui/index.css did, with a
   * translucent wash that measured 1.21:1 (dark) and 1.29:1 (light) against the panel: the token
   * pairs passed while the button read as disabled. No global rule may name the solid primary.
   */
  it('ui/index.css does not repaint the solid primary button', () => {
    const css = indexCss.replace(/\/\*[\s\S]*?\*\//g, '')
    const repaints = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => /\.ant-btn-(color-primary|primary)\b/.test(match[1]) && /\b(background|background-color|color|border-color)\s*:/.test(match[2]))
      .map((match) => match[1].trim())
    expect(repaints).toEqual([])
  })
})

/**
 * Body-text contrast, table-driven over EVERY text-role × surface pair in both modes.
 *
 * The suite above pins exactly one pairing (the primary CTA). That left the rest unguarded, and
 * one was failing in production: `faint` shipped as #7A7A7A in BOTH modes — the only greyscale key
 * that did not shift with the theme — measuring 3.94-4.29:1 on the surfaces it is rendered on, at
 * the 12-14px sizes CommandPalette uses it at. Below the 4.5:1 AA floor for normal-size text.
 *
 * Driving the assertion from the palettes themselves means a new text role or a new surface is
 * covered the moment it is added, rather than the moment someone remembers to add a test.
 */
describe('Body text — WCAG AA contrast across every text/surface pair', () => {
  const TEXT_ROLES = ['text', 'gray', 'faint'] as const
  const SURFACES = ['light', 'panelbg', 'background', 'lightgray'] as const

  const modes = [
    { name: 'light', palette: color },
    { name: 'dark', palette: colorDark },
  ] as const

  modes.forEach(({ name, palette }) => {
    TEXT_ROLES.forEach((role) => {
      SURFACES.forEach((surface) => {
        it(`${name}: ${role} on ${surface} passes AA >= 4.5:1`, () => {
          const ratio = contrastRatio(palette[role], palette[surface])
          expect(ratio).toBeGreaterThanOrEqual(4.5)
        })
      })
    })
  })

  it('faint differs per mode — a single value cannot clear both grounds', () => {
    expect(colorDark.faint).not.toBe(color.faint)
  })

  it('faint stays subordinate to gray in both modes', () => {
    // Hierarchy, not just legibility: raising faint to pass AA must not collapse it into `gray`.
    expect(contrastRatio(color.faint, color.background))
      .toBeLessThan(contrastRatio(color.gray, color.background))
    expect(contrastRatio(colorDark.faint, colorDark.background))
      .toBeLessThan(contrastRatio(colorDark.gray, colorDark.background))
  })
})

/**
 * T8 — `info` must be legible AND must not be the interaction blue.
 *
 * Before this, `info === primary` in both modes (#05629A / #2FBFE6), so an informational Alert was
 * pixel-identical to a primary Button and colour alone could not separate "status" from
 * "interactive". `info` now carries the desaturated blue-grey (#5F7285 / #8496AD): hue ~210 but low
 * saturation, so it reads as a note rather than a control, and sits visually subordinate to a CTA —
 * which is the correct hierarchy for information.
 *
 * The separation assertion is the load-bearing one. The contrast ones would still pass if someone
 * pointed `info` back at `primary`.
 */
describe('Info status colour — distinct from the interaction blue (T8)', () => {
  it('light info on the light panel passes AA ≥ 4.5:1', () => {
    expect(contrastRatio(color.info, '#FBFBFB')).toBeGreaterThanOrEqual(4.5)
  })

  it('light info on the light page background passes AA ≥ 4.5:1', () => {
    // The thinnest margin of the candidates considered (~4.55) — pinned so a future tweak that
    // darkens the background or lightens `info` fails here rather than in someone's eyes.
    expect(contrastRatio(color.info, color.background)).toBeGreaterThanOrEqual(4.5)
  })

  it('dark info on the dark panel passes AA ≥ 4.5:1', () => {
    expect(contrastRatio(colorDark.info, colorDark.panelbg)).toBeGreaterThanOrEqual(4.5)
  })

  it('info is NOT the primary in either mode — the whole point of the rule', () => {
    expect(color.info).not.toBe(color.primary)
    expect(colorDark.info).not.toBe(colorDark.primary)
  })

  it('info is not any of the three interaction blues', () => {
    const interaction = ['#11B2E2', '#2FBFE6', '#05629A']
    expect(interaction).not.toContain(color.info)
    expect(interaction).not.toContain(colorDark.info)
  })

  it('info follows the mode, unlike the darkBlue trap', () => {
    expect(colorDark.info).not.toBe(color.info)
    expect(relativeLuminance(colorDark.info)).toBeGreaterThan(relativeLuminance(color.info))
  })
})

/**
 * NON-TEXT contrast — the 3:1 floor WCAG sets for a meaningful icon, which is a different (and
 * lower) bar than the 4.5:1 above and therefore a separate block.
 *
 * Written because the notification list failed it in exactly one theme. Its warning triangle was a
 * hardcoded `#faad14` — antd's gold, 8.97:1 on the dark ground and **1.90:1 on the light one**. The
 * one glyph on the row whose job is to say "this needs attention" was the least visible thing on it
 * in light mode, and the defect could not be seen by anyone working in dark.
 *
 * So the pairs below are pinned in BOTH modes. A token that passes in one and fails in the other is
 * the failure this block exists to catch — a single-mode check would have called `#faad14` fine.
 */
describe('Status and de-emphasised icons — WCAG non-text contrast ≥ 3:1', () => {
  const NON_TEXT_MIN = 3

  it('warning reads on the light ground — the pairing that was failing at 1.90:1', () => {
    expect(contrastRatio(color.warning, color.light)).toBeGreaterThanOrEqual(NON_TEXT_MIN)
  })

  it('warning reads on the dark ground', () => {
    expect(contrastRatio(colorDark.warning, colorDark.light)).toBeGreaterThanOrEqual(NON_TEXT_MIN)
  })

  it('faint — the de-emphasised icon tier — reads in both modes', () => {
    expect(contrastRatio(color.faint, color.light)).toBeGreaterThanOrEqual(NON_TEXT_MIN)
    expect(contrastRatio(colorDark.faint, colorDark.light)).toBeGreaterThanOrEqual(NON_TEXT_MIN)
  })

  it('antd gold (#faad14) FAILS on the light ground — documents why the token is not it', () => {
    // Kept as an assertion rather than a comment: if a future palette change made this pass, the
    // reason the notification icon uses `warning` instead would have quietly stopped being true.
    expect(contrastRatio('#faad14', color.light)).toBeLessThan(NON_TEXT_MIN)
  })

  it('warning follows the mode — a fixed literal cannot', () => {
    expect(colorDark.warning).not.toBe(color.warning)
  })
})

/**
 * Preset Tag ink on its own fill — the blue ramps in the dark theme.
 *
 * A preset Tag (`<Tag color='blue'>`) paints antd's `<color>7` on `<color>1`. Under the dark
 * algorithm those come from the seed, and antd's stock `geekblue` seed gave #5273E0 on #131629:
 * 4.16:1, below AA for the 12px tags the builder uses ("Publishes to", "data", "1 data"). The dark
 * theme now seeds the blue ramps from colorDark; the light theme keeps antd's stock ramps untouched.
 */
describe('Preset blue Tags — WCAG AA ink on fill', () => {
  const PRESETS = ['blue', 'geekblue', 'cyan'] as const
  const ink = (map: Record<string, unknown>, preset: string) => String(map[`${preset}7`])
  const fill = (map: Record<string, unknown>, preset: string) => String(map[`${preset}1`])

  PRESETS.forEach((preset) => {
    it(`dark: ${preset} tag ink on its fill passes AA >= 4.5:1`, () => {
      const tokens = antdTheme.getDesignToken(darkTheme) as unknown as Record<string, unknown>
      expect(contrastRatio(ink(tokens, preset), fill(tokens, preset))).toBeGreaterThanOrEqual(4.5)
      // And on the surface it sits on, for a tag whose fill is barely distinct from it.
      expect(contrastRatio(ink(tokens, preset), colorDark.panelbg)).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('dark: the blue ramps are seeded from the dark palette', () => {
    expect(darkTheme.token?.blue).toBe(colorDark.blue)
    // Seeded from Krateo Blue's dark value, not the (now violet) primary: geekblue stays blue.
    expect(darkTheme.token?.geekblue).toBe('#2FBFE6')
  })

  it('light: the preset ramps are antd\'s own — unchanged', () => {
    expect(lightTheme.token?.blue).toBeUndefined()
    expect(lightTheme.token?.geekblue).toBeUndefined()
    const tokens = antdTheme.getDesignToken(lightTheme) as unknown as Record<string, unknown>
    expect(ink(tokens, 'blue').toLowerCase()).toBe('#0958d9')
    expect(ink(tokens, 'geekblue').toLowerCase()).toBe('#1d39c4')
  })
})

/**
 * T11: the whole portal wears Agentiko. The agent's accent IS the primary (the brand violet on light
 * ground, the tint #C27AFF on dark ground, where #9E00FF is only 3.6:1 — pinned so nobody
 * "restores" the pure violet in dark mode). The agent's filled controls use the brand gradient
 * under WHITE in both modes, the brand manual's pairing, never dark ink.
 */
describe('Agentiko — WCAG AA for the primary and the agent\'s surfaces', () => {
  it('light accent is the Agentiko brand violet and the gradient is the brand pair', () => {
    expect(agentikoBrand.light.accent).toBe('#9E00FF')
    expect(agentikoBrand.light.gradientStart).toBe('#9E00FF')
    expect(agentikoBrand.light.gradientEnd).toBe('#2213CF')
  })

  ;(['light', 'dark'] as const).forEach((mode) => {
    const ap = agentikoBrand[mode]
    const panel = mode === 'dark' ? colorDark.panelbg : color.panelbg
    const ground = mode === 'dark' ? colorDark.background : color.background

    it(`${mode}: the primary is the agent's accent`, () => {
      expect(mode === 'dark' ? colorDark.primary : color.primary).toBe(ap.accent)
      expect((mode === 'dark' ? darkTheme : lightTheme).token?.colorPrimary).toBe(ap.accent)
    })

    it(`${mode}: accent text on the panel and the page ground passes AA >= 4.5:1`, () => {
      expect(contrastRatio(ap.accent, panel)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(ap.accent, ground)).toBeGreaterThanOrEqual(4.5)
    })

    it(`${mode}: the agent's filled controls are the brand gradient under white, AA at both ends`, () => {
      expect(ap.fillStart).toBe('#9E00FF')
      expect(ap.fillEnd).toBe('#2213CF')
      expect(ap.onFill).toBe('#FFFFFF')
      ;[ap.fillStart, ap.fillEnd].forEach((fill) => {
        expect(contrastRatio(ap.onFill, fill)).toBeGreaterThanOrEqual(4.5)
      })
    })

    it(`${mode}: the nested antd theme carries the same accent, and a plain primary's label is the portal's`, () => {
      const nested = agentikoAntdTheme(mode)
      expect(nested.token?.colorPrimary).toBe(ap.accent)
      // White in light; in dark antd paints the accent #A86BDC, where white fails, so the panel ink.
      // The gradient control's white label is Button.module.css's, not this token.
      expect(nested.components?.Button?.primaryColor).toBe(mode === 'dark' ? colorDark.panelbg : ap.onFill)
    })
  })

  it('the pure brand violet FAILS AA on the dark panel (documents the dark tint)', () => {
    expect(contrastRatio('#9E00FF', colorDark.panelbg)).toBeLessThan(4.5)
    expect(agentikoBrand.dark.accent).not.toBe('#9E00FF')
  })
})

/**
 * The sidebar nav on its rail. The rail is black in both modes (T11): true black in dark mode,
 * the near-black ink #141414 in light mode, the same colours as the collapse trigger at its foot
 * (`Layout.triggerBg`), so every pair is checked on both. Translucent colours are composited over
 * the rail first, which is what is drawn. The selected item used to be a solid brand-violet block,
 * 3.90:1 against the black rail and the loudest thing on screen; it is now a 16% tint with an
 * accent bar, and the bar is what has to be seen (WCAG 1.4.11, >= 3:1). Text is 1.4.3 (>= 4.5:1).
 */
describe('Sidebar nav — every label, heading and the selected bar on the rail', () => {
  ([['light', color, lightTheme], ['dark', colorDark, darkTheme]] as const).forEach(([mode, palette, theme]) => {
    const rail = String(theme.components?.Layout?.triggerBg)
    const selectedRow = opaqueOver(palette.menuitembg, rail)

    it(`${mode}: the rail is near-black (${rail})`, () => {
      expect(['#000000', '#141414']).toContain(rail)
    })

    it(`${mode}: the selected item's accent bar ${sidebarNav.selectedBar} on the rail is >= 3:1`, () => {
      expect(contrastRatio(sidebarNav.selectedBar, rail)).toBeGreaterThanOrEqual(3)
    })

    it(`${mode}: the bar against the selected row's own tint (${selectedRow}) is >= 3:1`, () => {
      expect(contrastRatio(sidebarNav.selectedBar, selectedRow)).toBeGreaterThanOrEqual(3)
    })

    it(`${mode}: the selected label on the composited tint ${selectedRow} is >= 4.5:1`, () => {
      expect(contrastRatio(sidebarNav.itemActive, selectedRow)).toBeGreaterThanOrEqual(4.5)
    })

    it(`${mode}: an idle label and icon on the rail is >= 4.5:1`, () => {
      expect(contrastRatio(opaqueOver(sidebarNav.item, rail), rail)).toBeGreaterThanOrEqual(4.5)
    })

    it(`${mode}: the marks on an entry that could not be checked are >= 3:1 on the rail and the selected row`, () => {
      for (const mark of [sidebarNav.unchecked, sidebarNav.broken]) {
        expect(contrastRatio(mark, rail)).toBeGreaterThanOrEqual(3)
        expect(contrastRatio(mark, selectedRow)).toBeGreaterThanOrEqual(3)
      }
    })

    it(`${mode}: a group heading on the rail is >= 4.5:1, and quieter than an item`, () => {
      const heading = opaqueOver(sidebarNav.group, rail)
      expect(contrastRatio(heading, rail)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(heading, rail)).toBeLessThan(contrastRatio(opaqueOver(sidebarNav.item, rail), rail))
    })

    it(`${mode}: the selected row is a tint, not a block — the bar carries the state`, () => {
      expect(contrastRatio(selectedRow, rail)).toBeLessThan(1.5)
    })
  })
})

/**
 * C1 (X4 audit, WCAG 1.4.3): every text token antd emits for the theme, on every neutral surface.
 *
 * The theme used to set only `colorTextBase`, so antd derived secondary, tertiary and placeholder
 * text as see-through blends of it: 2.95:1 for secondary text in light mode, 1.74:1 (light) and
 * 2.19:1 (dark) for placeholders. The palette roles above all passed, and nothing checked what antd
 * actually paints. This block reads the tokens from antd itself (`getDesignToken`), so the list is
 * whatever antd derives today: a token antd adds later, or an override that brings a blend back, is
 * covered without anyone editing this file. An rgba token is composited over the surface first,
 * which is what the eye (and axe) sees.
 *
 * `colorTextLightSolid` is the one emitted text token not swept here, because antd paints it only
 * ON a solid colour fill (a primary or danger button, a badge count), never on these surfaces: on
 * white it is white. The Button's pairing is pinned by the CTA block at the top of this file; the
 * token's other fills (badge counts, solid tags) are not pinned here.
 */
describe('antd text tokens — WCAG AA on every neutral surface (C1)', () => {
  const ON_FILL_ONLY = ['colorTextLightSolid']
  const SURFACES = ['background', 'panelbg', 'lightgray'] as const

  /** `#rgb`, `#rrggbb` or `rgb[a](r, g, b[, a])` → channels 0-255 and alpha 0-1. */
  const parseColour = (value: string): { a: number; b: number; g: number; r: number } => {
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)
    if (hex) {
      const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1]
      return { a: 1, b: parseInt(digits.slice(4, 6), 16), g: parseInt(digits.slice(2, 4), 16), r: parseInt(digits.slice(0, 2), 16) }
    }
    const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value)
    if (rgb) {
      return { a: rgb[4] === undefined ? 1 : Number(rgb[4]), b: Number(rgb[3]), g: Number(rgb[2]), r: Number(rgb[1]) }
    }
    throw new Error(`unparseable colour ${value}`)
  }

  /** The opaque colour a (possibly translucent) token renders as over an opaque surface. */
  const composite = (token: string, surface: string): string => {
    const fg = parseColour(token)
    const bg = parseColour(surface)
    const mix = (top: number, under: number) => Math.round(top * fg.a + under * (1 - fg.a)).toString(16).padStart(2, '0')
    return `#${mix(fg.r, bg.r)}${mix(fg.g, bg.g)}${mix(fg.b, bg.b)}`
  }

  const modes = [
    { name: 'light', palette: color, theme: lightTheme },
    { name: 'dark', palette: colorDark, theme: darkTheme },
  ] as const

  modes.forEach(({ name, palette, theme }) => {
    const emitted = antdTheme.getDesignToken(theme) as unknown as Record<string, unknown>
    const textTokens = Object.keys(emitted).filter((key) => key.startsWith('colorText')).sort()

    it(`${name}: antd emits the text tokens this sweep expects to find`, () => {
      // Guards the sweep itself: if the filter matched nothing (a renamed token family, a broken
      // getDesignToken), every assertion below would pass vacuously.
      expect(textTokens).toEqual(expect.arrayContaining(['colorText', 'colorTextPlaceholder', 'colorTextSecondary', 'colorTextTertiary', ...ON_FILL_ONLY]))
    })

    textTokens.filter((token) => !ON_FILL_ONLY.includes(token)).forEach((token) => {
      SURFACES.forEach((surface) => {
        it(`${name}: ${token} on ${surface} passes AA >= 4.5:1`, () => {
          const value = String(emitted[token])
          const ratio = contrastRatio(composite(value, palette[surface]), palette[surface])
          expect(ratio, `${name} ${token} (${value}) on ${surface} (${palette[surface]}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        })
      })
    })
  })

  it('the derived tiers are the palette roles, not blends — secondary is `gray`, placeholder is `faint`', () => {
    expect(lightTheme.token?.colorTextSecondary).toBe(color.gray)
    expect(lightTheme.token?.colorTextPlaceholder).toBe(color.faint)
    expect(darkTheme.token?.colorTextSecondary).toBe(colorDark.gray)
    expect(darkTheme.token?.colorTextPlaceholder).toBe(colorDark.faint)
  })
})

/**
 * `blue` is the Agentiko brand blue (T11): #2213CF on light ground, its tint #9C8FFF on dark, where
 * the brand blue is 1.9:1 — the same pair the brand gradient ends on. It was the Krateo blue
 * #11B2E2 in both modes, 2.4:1 on white: every `color: blue` tag, cell and stat failed AA in light.
 */
describe('blue — the Agentiko brand blue, AA in both modes', () => {
  it('is the end of the brand gradient in each mode', () => {
    expect(color.blue).toBe(agentikoBrand.light.gradientEnd)
    expect(colorDark.blue).toBe(agentikoBrand.dark.gradientEnd)
  })

  ;([['light', color], ['dark', colorDark]] as const).forEach(([mode, palette]) => {
    it(`${mode}: blue text on the panel and the page ground passes AA >= 4.5:1`, () => {
      expect(contrastRatio(palette.blue, palette.panelbg)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(palette.blue, palette.background)).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('stays apart from the primary violet in both modes', () => {
    expect(color.blue).not.toBe(color.primary)
    expect(colorDark.blue).not.toBe(colorDark.primary)
  })
})

/**
 * Coloured fills under `colorTextLightSolid`, per component: the rule the primary Button follows,
 * mirrored where a fill turns light in dark mode. antd paints these labels and icons
 * `colorTextLightSolid`, white by default. In dark the fills below are light tints, so white failed
 * on each; the theme gives those components the dark ink (`colorDark.panelbg`) and nothing else.
 *
 * Every colour is the one antd PAINTS: the fill is read from `getDesignToken`, because antd's dark
 * algorithm moves the seeds before painting (the dark primary seed #C27AFF is painted #A86BDC), and
 * the ink is the component's own override where the theme sets one, else antd's token, which is
 * how antd merges a component token over the global one. The components' tests read the same pairs
 * off the rendered DOM (Steps, ListView, SiderFooter, UserMenu).
 */
describe('Coloured fills — the ink each component paints on its fill, in both modes', () => {
  type Component = 'Avatar' | 'Steps' | 'Tooltip'
  const themes = { dark: darkTheme, light: lightTheme } as const
  const emitted = (mode: keyof typeof themes) => antdTheme.getDesignToken(themes[mode])
  const ink = (mode: keyof typeof themes, component: Component): string =>
    String(themes[mode].components?.[component]?.colorTextLightSolid ?? emitted(mode).colorTextLightSolid)
  const PAIRS: { component: Component; fill: (mode: keyof typeof themes) => string; minimum: number; name: string }[] = [
    // The current step's number on the primary (create wizard, architecture, remediation, review steps).
    { component: 'Steps', fill: (mode) => emitted(mode).colorPrimary, minimum: 4.5, name: 'the current step number on the primary' },
    // A photo-less user's initials: the sidebar footer, the header trigger, the account menu.
    { component: 'Avatar', fill: (mode) => emitted(mode).colorTextPlaceholder, minimum: 4.5, name: 'a photo-less avatar\'s initials on its default fill' },
  ]

  ;(['light', 'dark'] as const).forEach((mode) => {
    PAIRS.forEach(({ component, fill, minimum, name }) => {
      it(`${mode}: ${name} passes >= ${minimum}:1`, () => {
        const [label, ground] = [sixDigit(ink(mode, component)), sixDigit(fill(mode))]
        const ratio = contrastRatio(label, ground)
        expect(ratio, `${mode} ${component} ${label} on ${ground} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum)
      })
    })
  })

  it('dark: white on each of those fills FAILS (documents the flip)', () => {
    PAIRS.forEach(({ fill, minimum, name }) => {
      expect(contrastRatio('#FFFFFF', sixDigit(fill('dark'))), name).toBeLessThan(minimum)
    })
  })

  it('the flip is per component, never global, and light mode keeps antd\'s white', () => {
    expect(darkTheme.token?.colorTextLightSolid).toBeUndefined()
    expect(darkTheme.components?.Steps?.colorTextLightSolid).toBe(colorDark.panelbg)
    expect(darkTheme.components?.Avatar?.colorTextLightSolid).toBe(colorDark.panelbg)
    expect(lightTheme.components?.Steps?.colorTextLightSolid).toBeUndefined()
    expect(lightTheme.components?.Avatar?.colorTextLightSolid).toBeUndefined()
  })

  it('Tooltip keeps white in dark: dark ink on its fill would fail (1.47:1)', () => {
    const spotlight = sixDigit(emitted('dark').colorBgSpotlight)
    expect(darkTheme.components?.Tooltip?.colorTextLightSolid).toBeUndefined()
    expect(contrastRatio(sixDigit(ink('dark', 'Tooltip')), spotlight)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(colorDark.panelbg, spotlight)).toBeLessThan(4.5)
  })
})

/**
 * A List row's icon disc wears the colour its CR names (getColorCode resolves a palette NAME for
 * the mode; an unknown name falls back to `dark`), so its glyph ink is chosen per fill by
 * `inkOnFill`: white, antd's look, wherever white reaches 3:1, and the dark ink only where white
 * fails. A single ink failed somewhere in each direction: white on the dark `gray` is 2.61:1, the
 * dark ink on `menubgend` 1.87:1.
 *
 * Swept over EVERY palette colour in both modes, from the palettes themselves, so a colour added
 * later is covered the moment it exists. The ratio is computed here, independently of the module
 * under test; a translucent colour is measured as it paints, over the mode's surface.
 */
describe('List row icons — white where it reads, the dark ink where it does not, on every row colour', () => {
  const NON_TEXT_MIN = 3
  const channels = (value: string): number[] => {
    const hex = /^#([0-9a-f]{6})$/i.exec(value)
    if (hex) { return [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16)).concat(1) }
    const rgb = /^rgba?\(([^)]*)\)$/i.exec(value)
    if (!rgb) { throw new Error(`unparseable colour ${value}`) }
    const parts = rgb[1].split(',').map(Number)
    return parts.length === 3 ? [...parts, 1] : parts
  }
  /** The opaque colour `fill` paints over the surface `ground`. */
  const painted = (fill: string, ground: string): string => {
    const [red, green, blue, alpha] = channels(fill)
    return toHex([red, green, blue].map((channel, index) => channel * alpha + toRgb(ground)[index] * (1 - alpha)))
  }

  ;([['light', color], ['dark', colorDark]] as const).forEach(([mode, palette]) => {
    (Object.keys(palette) as (keyof typeof palette)[]).forEach((name) => {
      it(`${mode}: the icon on a \`${name}\` disc is white if white passes ${NON_TEXT_MIN}:1, else the dark ink, which passes`, () => {
        const fill = painted(palette[name], palette.panelbg)
        const ink = inkOnFill(palette[name], mode)
        const white = contrastRatio('#FFFFFF', fill)
        expect(ink, `${mode} ${name}: white on ${fill} = ${white.toFixed(2)}:1`).toBe(white >= NON_TEXT_MIN ? '#FFFFFF' : colorDark.panelbg)
        const ratio = contrastRatio(ink, fill)
        expect(ratio, `${mode} ${name}: ${ink} on ${fill} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(NON_TEXT_MIN)
      })
    })
  })

  it('the rule\'s threshold is the icon floor, and its inks are white and the dark ink', () => {
    expect(ICON_CONTRAST_MIN).toBe(NON_TEXT_MIN)
    expect(ON_FILL_INKS).toEqual({ dark: colorDark.panelbg, white: '#FFFFFF' })
  })

  it('no single ink would do: white fails on the dark `gray`, the dark ink on `menubgend`', () => {
    expect(contrastRatio(ON_FILL_INKS.white, colorDark.gray)).toBeLessThan(NON_TEXT_MIN)
    expect(contrastRatio(ON_FILL_INKS.dark, colorDark.menubgend)).toBeLessThan(NON_TEXT_MIN)
    expect(inkOnFill(colorDark.gray, 'dark')).toBe(colorDark.panelbg)
    expect(inkOnFill(colorDark.menubgend, 'dark')).toBe('#FFFFFF')
  })
})

/**
 * The keyboard focus ring (ui/index.css, Tier-2 locked), WCAG 1.4.11: a focus indicator needs 3:1
 * against what it is drawn over. The ring is 2px of `--primary-color` with a 2px offset, so it sits
 * on the surface AROUND the control, never on the control's own fill: the page ground, a panel or
 * card, an elevated popover or modal, a table header or hover row, and the black sidebar rail.
 *
 * antd Buttons are named in the same rule, because antd's own Button outline outranks the universal
 * selector and paints `colorPrimaryBorder` instead. The last test documents that colour failing, so
 * removing the Button selector is not a neutral clean-up. The rule's shape is read from the
 * stylesheet, so the colour paired here is the one the ring actually uses.
 */
describe('Focus ring — WCAG 1.4.11 >= 3:1 on every surface it is drawn over', () => {
  const NON_TEXT_MIN = 3
  const css = indexCss.replace(/\/\*[\s\S]*?\*\//g, '')
  const ring = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((match) => ({ body: match[2], selectors: match[1].split(/,(?![^(]*\))/).map((selector) => selector.trim()) }))
    .find((rule) => rule.selectors.includes('*:focus-visible'))

  it('index.css declares the ring: 2px solid --primary-color, 2px offset', () => {
    expect(ring, 'no `*:focus-visible` rule in index.css').toBeDefined()
    expect(ring?.body).toMatch(/outline:\s*2px solid var\(--primary-color\);/)
    expect(ring?.body).toMatch(/outline-offset:\s*2px;/)
  })

  it('the same rule names every enabled antd Button, at antd\'s own specificity', () => {
    expect(ring?.selectors).toContain('.ant-btn:not(:disabled):focus-visible')
  })

  ;([['light', color, lightTheme], ['dark', colorDark, darkTheme]] as const).forEach(([mode, palette, theme]) => {
    const rail = String(theme.components?.Layout?.triggerBg)
    const surfaces: [string, string][] = [
      ['page ground (background)', palette.background],
      ['panel / card (panelbg)', palette.panelbg],
      ['popover / modal (light = colorBgElevated)', palette.light],
      ['table header / hover (lightgray)', palette.lightgray],
      ['sidebar rail (Layout.triggerBg)', rail],
    ]

    surfaces.forEach(([name, surface]) => {
      it(`${mode}: the ring (${palette.primary}) on the ${name} ${surface} is >= 3:1`, () => {
        const ratio = contrastRatio(palette.primary, surface)
        expect(ratio, `${mode} ring ${palette.primary} on ${surface} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(NON_TEXT_MIN)
      })
    })

    it(`${mode}: inside the Agentiko rail the re-pointed --primary-color is the same colour`, () => {
      expect(agentikoBrand[mode].accent).toBe(palette.primary)
    })

    it(`${mode}: antd's own Button outline (colorPrimaryBorder) FAILS on the panel (documents the Button selector)`, () => {
      const antdRing = String((antdTheme.getDesignToken(theme) as unknown as Record<string, unknown>).colorPrimaryBorder)
      expect(contrastRatio(antdRing, palette.panelbg)).toBeLessThan(NON_TEXT_MIN)
    })
  })
})

/**
 * T7 for the CR colour vocabulary (frontend#805). A CR names a colour and a widget draws it as TEXT:
 * a Tag pill's label (on its own tint), a Table cell, a Statistic. So every name in the shared
 * schema clears AA for body text on the panel, on the page ground and on a pill's tint, in both
 * modes. Swept from the schema itself, so a name added there is measured the moment it exists.
 * `cyan` and `olive` (light) and `violet` (dark) were moved to pass; the pill's tint went from 15%
 * to 7%, where the brand-locked `primary` and `info` fell to 4.1:1.
 */
describe('CR colour vocabulary — every name reads as text, in both modes (T7, #805)', () => {
  ([['light', color], ['dark', colorDark]] as const).forEach(([mode, palette]) => {
    for (const name of colorVocabulary.enum as (keyof typeof color)[]) {
      const ink = palette[name]
      const grounds = {
        'a pill\'s tint': tintOf(ink, TAG_TINT_SHARE / 100, palette.panelbg),
        'the page ground': palette.background,
        'the panel': palette.panelbg,
      }
      for (const [groundName, ground] of Object.entries(grounds)) {
        it(`${mode}: \`${name}\` on ${groundName} passes AA >= 4.5:1`, () => {
          const ratio = contrastRatio(ink, ground)
          expect(ratio, `${mode} ${name} ${ink} on ${ground} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  })
})

describe('Selected row — it stands off the elevated surface it sits on', () => {
  // The palette (a modal) and the account menu (a popover) paint `colorBgElevated` = `light`. In dark the old
  // row colour (`lightgray`) was that same #1C1626, so the keyboard's selection could not be seen.
  const SELECTED_ROW_MIN = 1.2
  ;([['light', color], ['dark', colorDark]] as const).forEach(([mode, palette]) => {
    it(`${mode}: selected row vs elevated surface is >= ${SELECTED_ROW_MIN}:1`, () => {
      const ratio = contrastRatio(palette.rowselected, palette.light)
      expect(ratio, `${mode} ${palette.rowselected} on ${palette.light} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(SELECTED_ROW_MIN)
    })
    it(`${mode}: the row's text keeps AA >= 4.5:1 on the selected row`, () => {
      expect(contrastRatio(palette.text, palette.rowselected)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(palette.gray, palette.rowselected)).toBeGreaterThanOrEqual(4.5)
    })
  })
  it('the elevated surface is what antd paints popovers and modals with', () => {
    expect(String(lightTheme.token?.colorBgElevated)).toBe(color.light)
    expect(String(darkTheme.token?.colorBgElevated)).toBe(colorDark.light)
  })
})
