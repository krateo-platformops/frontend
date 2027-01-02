/* eslint-disable sort-keys/sort-keys-fix */
// Token scales are ordered semantically (xs → xl, token before components), not alphabetically.
import { generate } from '@ant-design/colors'
import { theme as antdAlgorithms, type ThemeConfig } from 'antd'

import { agentikoBrand, agentikoSemantic } from './agentikoBrand'
import { contrastRatio, tintOf } from './contrast'
import { primaryLinks } from './primaryLinks'
import { withSelectedEntry } from './selectedEntry'
import { sidebarNav } from './sidebarNav'

/**
 * Single source of truth for the design system. Everything else derives from
 * here: the antd `ThemeConfig` (`lightTheme` / `darkTheme`) and the `:root` CSS
 * custom properties (`cssVariables`) consumed by `*.module.css`.
 *
 * BRAND = Agentiko (since 2026-11-06, design rule T11). Krateo PlatformOps has no brand manual of
 * its own; Agentiko's ("Brand Guidelines — AGENTIKO", SocialFOX 09/2026) is applied to the whole
 * portal, open source or licensed alike — the licence only switches the agent on. Primary Violet
 * #9E00FF (dark-mode text tint #C27AFF), Blue #2213CF, Lilac #DCD8F1, Black; neutrals carry a
 * slight violet bias; the sidebar is black in both modes; Syne is the display face (page titles,
 * the sign-in heading), Inter the face of everything else, JetBrains Mono the face of data. The
 * Krateo logo stays, drawn in lilac. Before that the brand was "Krateo Brand Identity v2" (blue,
 * issue #49) — the key NAMES below are from that era and unchanged, so widget CRs and
 * getColorCode() keep working. Status is a Tier-2-locked semantic set: green #00D690, amber
 * #FFAA00, red #FF7A7A (dark), info blue. Signal Yellow #E8FF00 is RESERVED for the
 * "Agentiko/AI agent is EXECUTING" state ONLY (never a CTA/decoration/link). The sidebar is black
 * (`menubgstart`/`menubgend`); deriving it from colorPrimary (issue #52, navGradientFrom()) is an
 * opt-in tenant override. The focus ring is the primary — #9E00FF light / #C27AFF dark
 * (`color-border-focus`). Values retargeted onto the fork's runtime emitter (this file →
 * `cssVariables` + antd bridge). `cssVariables` now ALSO emits the canonical `--krateo-*` token
 * set (issue #49 §1.2–1.5: base + mode-aware semantic + chart) alongside the legacy `--*-color`
 * aliases; migrating component CSS from the aliases to `--krateo-*` is the deferred follow-up (§2).
 * The legacy key NAMES are unchanged so the toggle, CSS vars, antd ConfigProvider and
 * `getColorCode()` keep working — only the values changed (amber Petrol → blue v2 → Agentiko).
 */

export type ThemeMode = 'light' | 'dark'

// Light mode — designed on its own terms (NOT a dark inversion). Agentiko violet on a paper
// canvas with a violet bias; AA-tuned dark text. Status keys reused by widget CRs: green=success(teal-
// green), orange/warning=warning(amber), red/error=error(crimson), blue/primary/info=brand,
// cyan/teal=healthy accent, magenta/violet=drift/chart. Chart-cat anchors (teal/olive/slate)
// added for getColorCode() parity with the v2 chart palette.
export const color = {
  accent2: '#0E9488',
  accentSoft: '#F4EEFF',
  background: '#F7F6FB',
  // The Agentiko brand blue (T11): AA on the light grounds; the pair the brand gradient ends on.
  blue: '#2213CF',
  border: '#E5E2F0',
  dark: '#141414',
  // Retired (frontend#805): the Sovereign blue did not follow dark mode (T8). Kept as an alias of
  // `blue` until no CR names it.
  darkBlue: '#2213CF',
  // Status keys double as widget-CR Tag INK (getTagStyle), so in light mode they use the v2
  // AA-safe `-text` variants (≥4.5:1 as text), not the brighter fill/dot base (#DE3B3B/#009765/
  // #FFAA00, which are 3:1 non-text). Dark mode keeps the bright bases (they pass on the void).
  error: '#B92F2F',
  errorSoft: '#FEECEC',
  // AA-pinned. Was #7A7A7A in BOTH modes — the one greyscale key that did not shift with the
  // theme — which measured 3.94-4.29:1 on the surfaces it is used on and FAILED WCAG AA for
  // normal-size text (it is used at 12-14px in CommandPalette). Now per-mode and >= 4.68:1 on
  // every surface, while staying subordinate to `gray`. Pinned by tokens.contrast.test.ts.
  faint: '#6A6480',
  gray: '#5E5873',
  green: '#00744E',
  info: '#5F7285',
  light: '#FFFFFF',
  lightgray: '#F1EFF7',
  line: '#E5E2F0',
  // Agentiko's "sfumatura", violet → blue — the LOGIN marketing panel only (Login.module.css).
  menubgend: '#2213CF',
  menubgstart: '#9E00FF',
  // Text ON the login gradient. Theme-INVARIANT on purpose, exactly like the two stops above:
  // that gradient is the same in both palettes, so a theme-aware text token would put dark text
  // on a dark ground in light mode. White measures 5.4:1 on menubgstart (the brand violet) and
  // 11.5:1 on menubgend (the brand blue), so it clears AA at both ends.
  onmenubg: '#FFFFFF',
  menuitem: 'rgba(255,255,255,0.62)',
  // The selected sidebar item's background: a 16% tint of the dark-mode primary #C27AFF, not a
  // solid block (the solid brand violet was the loudest thing on screen, 3.9:1 against the rail).
  // The tint is a background, not the state: the 3px `nav-item-selected-bar` beside it carries
  // that. The sidebar is black in both modes, so this is mode-invariant. A tenant Theme's
  // custom.menu.itemSelectedBg still replaces it (--menuitembg-color).
  menuitembg: 'rgba(194, 122, 255, 0.16)',
  orange: '#8A5C00',
  panelbg: '#FFFFFF',
  primary: '#9E00FF',
  // The row a person has selected (the palette) or points at (the account menu's items) on an ELEVATED
  // surface (popover, modal = `light`). `lightgray` is that same colour in dark (#1C1626), so a selection
  // vanished there; this is one step off the elevated surface in both modes. Pinned by tokens.contrast.test.ts.
  rowselected: '#EAE6F5',
  red: '#B92F2F',
  success: '#00744E',
  successSoft: '#E3FBF2',
  text: '#141414',
  violet: '#722ED1',
  warning: '#8A5C00',
  warningSoft: '#FFF6E0',
  // v2 status/chart language (explicit aliases for widget CR `color:` refs).
  // cyan and olive are drawn as TEXT by Tag pills and Table cells: darkened from #0E9488 and
  // #879500 (3.7 and 3.3:1 on white) to clear 4.5:1 on the panel, the page and a pill's tint.
  cyan: '#0C7C72',
  magenta: '#C13B7E',
  amber: '#8A5C00',
  gold: '#8A5C00',
  teal: '#0C7C72',
  olive: '#697400',
  slate: '#5F7285',
} as const

/**
 * Dark mode — a violet-black canvas. `background` = app, `panelbg` = surface (card),
 * `light` = elevated (popover/hover), `dark` = ink (#FFFFFF strongest foreground). Brand violet
 * as TEXT is the tint #C27AFF (the brand #9E00FF is 3.6:1 here); filled controls keep the brand
 * violet under white (see the `action-primary-fill` tokens). Status brighter for the void.
 */
export const colorDark: Record<keyof typeof color, string> = {
  accent2: '#2CC5B9',
  accentSoft: 'rgba(158,0,255,0.18)',
  background: '#07050C',
  // The brand blue is 1.9:1 here: its tint, the end of the dark marks' gradient (agentikoBrand).
  blue: '#9C8FFF',
  border: '#3A3148',
  dark: '#FFFFFF',
  darkBlue: '#9C8FFF',
  // Danger INK in dark (a Tag's label, antd's colorError seed): the stock #F84C4C is 4.35:1 on a
  // Tag's 14% tint over the elevated surface, and antd paints #D64444 from it (4.32:1 on the panel).
  // #FF7A7A is 5.6:1 or better on every dark ground and tint. Pinned by tokens.controls.contrast.test.ts.
  error: '#FF7A7A',
  errorSoft: '#401010',
  faint: '#8C86A0',
  gray: '#A39DB5',
  green: '#00D690',
  info: '#8496AD',
  light: '#1C1626',
  lightgray: '#1C1626',
  line: '#2A2238',
  menubgend: '#2213CF',
  menubgstart: '#9E00FF',
  // Text ON the login gradient. Theme-INVARIANT on purpose, exactly like the two stops above:
  // that gradient is the same in both palettes, so a theme-aware text token would put dark text
  // on a dark ground in light mode. White measures 5.4:1 on menubgstart and 11.5:1 on
  // menubgend, so it clears AA at both ends.
  onmenubg: '#FFFFFF',
  menuitem: 'rgba(255,255,255,0.62)',
  // Mode-invariant, as in the light palette: the selected item's 16% tint of #C27AFF.
  menuitembg: 'rgba(194, 122, 255, 0.16)',
  orange: '#FFAA00',
  panelbg: '#120E1A',
  primary: '#C27AFF',
  // The row a person has selected (the palette) or points at (the account menu's items) on an ELEVATED
  // surface (popover, modal = `light`). `lightgray` is that same colour in dark (#1C1626), so a selection
  // vanished there; this is one step off the elevated surface in both modes. Pinned by tokens.contrast.test.ts.
  rowselected: '#3A3148',
  red: '#FF7A7A',
  success: '#00D690',
  successSoft: '#003323',
  text: '#FFFFFF',
  // Lightened from #9350DB (4.0:1 on the panel) to clear 4.5:1 as text.
  violet: '#A167E0',
  warning: '#FFAA00',
  warningSoft: '#3D2900',
  cyan: '#2CC5B9',
  magenta: '#E060A8',
  amber: '#FFAA00',
  gold: '#FFAA00',
  teal: '#2CC5B9',
  olive: '#AEC000',
  slate: '#8496AD',
}

/**
 * Spacing scale. `xxs`/`xsm`/`smd` fill what a doubling scale skips.
 *
 * Measured before adding them: of 211 hardcoded padding/margin/gap declarations, the commonest
 * off-scale values were 6px (×17), 12px (×12) and 2px (×10) — and 6 and 12 are exactly the gaps
 * between 4→8 and 8→16. A scale that doubles is too coarse for a dense console, and the UI had
 * been reaching past it 162 times rather than once. Adding these three makes 39 of those
 * declarations correct as written; 5/7/10 remain genuine drift and round to a neighbour.
 */
export const spacing = { xxs: 2, xs: 4, xsm: 6, sm: 8, smd: 12, md: 16, lg: 24, xl: 32 } as const

// v2 radii: 2 (sm) / 4 (md, default) / 8 (lg) / 12 (xl).
export const radius = { sm: 2, md: 4, lg: 8, xl: 12 } as const

// #86 §0.10: the single source for the app-chrome header height. The main header (Layout.module.css)
// and the docked Agentiko rail header (AgentikoRail.module.css) both consumed a hardcoded `64px`
// that only COINCIDENTALLY matched; emitting `--header-h` from here links them so a future change
// moves both together.
export const layout = { headerHeight: 64, headerIconSize: 36 } as const

/** Light elevation — soft, low-contrast shadows on a light canvas. */
export const elevation = {
  sm: '0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)',
  md: '0 4px 10px rgba(16,24,40,0.08)',
  lg: '0 12px 28px rgba(16,24,40,0.10)',
} as const

/** Dark elevation — near-flat; depth from the base→surface tint step, not drop shadows. */
export const elevationDark = {
  sm: '0 1px 2px rgba(0,0,0,0.45)',
  md: '0 2px 6px rgba(0,0,0,0.5)',
  lg: '0 10px 28px rgba(0,0,0,0.55)',
} as const

export const typography = {
  // The body face: text, labels, inputs, tables, the menu (2026-11-11, the login and sidebar
  // redesign). From 2026-11-06 Syne, Agentiko's display face, set every role, and at 12-14px its
  // wide letters took 10-15% more width than Inter, with tighter openings on a, e and g: narrow
  // sidebar labels and table columns paid for it. Inter is the face the layout was tuned on.
  family: 'Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif',
  // The display role, and only it: page titles (PageHeader, ScreenHeader, a heading Paragraph), the
  // sign-in heading, the agent's own titles. Inter is its first fallback. The faces are bundled
  // (src/theme/fonts.ts); the visual harness loads the same module.
  display: 'Syne, Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, "Courier New", monospace',
  // No `size` here any more. The legacy 6-step `--font-size-*` scale (12/14/16/18/24/30) shipped
  // beside the canonical `--krateo-text-*` roles until every consumer moved; 14, 16 and 24 had no
  // canonical role and were rounded to body-sm / body / h3. One type scale, see T3.
  weight: { lighter: 300, light: 400, medium: 500, bold: 600, bolder: 700 },
} as const

export const motion = { fast: '0.12s', mid: '0.24s', slow: '0.4s' } as const

/**
 * Brand v2 canonical `--krateo-*` design tokens (issue #49 §1.2–1.5), emitted at runtime by
 * `cssVariables()` alongside the legacy `--*-color` aliases (the component-CSS migration to
 * `--krateo-*` is a deliberate follow-up per the issue §2 note). Mode-independent base tokens +
 * mode-aware semantic + chart sets. Names/values are verbatim from the issue spec.
 */
export const KRATEO_BASE: Record<string, string> = {
  'space-1': '4px',
  'space-2': '8px',
  'space-3': '12px',
  'space-4': '16px',
  'space-6': '24px',
  'space-8': '32px',
  'space-12': '48px',
  'space-16': '64px',
  'space-24': '96px',
  'radius-none': '0',
  'radius-sm': '2px',
  'radius-md': '4px',
  'radius-lg': '8px',
  'radius-full': '999px',
  'motion-instant': '0ms',
  'motion-fast': '120ms',
  'motion-standard': '240ms',
  'motion-deliberate': '400ms',
  'motion-ease': 'cubic-bezier(0.16, 1, 0.3, 1)',
  'font-display': 'Syne, Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif',
  'font-ui': 'Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
  'font-mono': '"JetBrains Mono", "Courier New", monospace',
  // The agent's own face for its controls and text: the body face, like `font-ui`. Its titles take
  // `font-display`. Kept as its own token so the agent's surfaces can diverge without touching CSS.
  'font-agentiko': 'Inter, Roboto, "Helvetica Neue", Arial, sans-serif',
  'text-display': '64px',
  'text-h1': '40px',
  'text-h2': '30px',
  'text-h3': '22px',
  'text-h4': '17px',
  'text-body-lg': '18px',
  'text-body': '15px',
  'text-body-sm': '13px',
  'text-label': '13px',
  'text-caption': '12px',
  // The micro-label tier — column headers, card eyebrows, status captions. Uppercase, usually
  // mono, and BELOW `text-caption`: the scale's old floor was 12px while 52 declarations across
  // twelve files sat at 9.5-11px. They were not drift FROM the scale, they were beneath it, and
  // they span 1.5px — one tier that drifted because nothing named it, not four deliberate ones.
  // Two steps consolidate all 52. (The same twelve files also agreed, unprompted, on
  // letter-spacing 0.08em — see C17.)
  'text-label-sm': '11px',
  'text-label-xs': '10px',
  'text-code': '13px',
  'text-metric': '28px',
  // Nav colours are mode-independent: the Agentiko sidebar is black in both modes, so its
  // text is light in both. The rail colour itself is emitted in cssVariables().
  'nav-item': sidebarNav.item,
  'nav-item-active': sidebarNav.itemActive,
  // A hovered item's label. Its own variable so a tenant's custom.menu.itemHoverColor can set it apart
  // from the selected label; by default it is the same colour the hover always was.
  'nav-item-hover': sidebarNav.itemActive,
  'nav-item-selected-bar': sidebarNav.selectedBar,
  'nav-group': sidebarNav.group,
  'nav-unchecked': sidebarNav.unchecked,
  'nav-broken': sidebarNav.broken,
}

/**
 * OPT-IN helper (issue #52): derive a sidebar gradient from a `colorPrimary`. This is NO LONGER the
 * default rail appearance — per the issue maintainer's clarification the default rail equals
 * colorBgContainer (see cssVariables), so the sidebar blends with the app surface and has no colour
 * of its own. This helper stays exported for a tenant who *does* want the rail to track a custom
 * `colorPrimary`: `@ant-design/colors` generate() yields a 10-shade ramp and we take a deep pair
 * (dark enough for light nav text), mode-aware. Consumed by the Theme widget only when a tenant
 * opts in; a tenant Theme CR's `custom.sidebar` remains the explicit override.
 */
export const navGradientFrom = (primary: string, mode: ThemeMode): { start: string; end: string } => {
  const ramp = generate(primary)
  return mode === 'dark' ? { start: ramp[7], end: ramp[9] } : { start: ramp[6], end: ramp[8] }
}

export const navGradient = (mode: ThemeMode): { start: string; end: string } =>
  navGradientFrom(mode === 'dark' ? colorDark.primary : color.primary, mode)

/** The agent's brand palette lives in agentikoBrand.ts; re-exported so importers of `tokens` keep working. */
export { agentikoBrand }

/** The antd theme the agent's surfaces nest under their own ConfigProvider (it merges onto the root
 * theme): antd's buttons, links and focus inside the rail follow Agentiko, nothing outside does. */
export const agentikoAntdTheme = (mode: ThemeMode): ThemeConfig => {
  const ap = agentikoBrand[mode]
  return {
    token: {
      colorPrimary: ap.accent,
      colorPrimaryHover: ap.accentHover,
      colorPrimaryActive: ap.accentActive,
      colorLink: ap.accent,
      colorLinkHover: ap.accentHover,
      colorLinkActive: ap.accentActive,
    },
    components: {
      // The label of a plain primary inside an agent surface. antd paints it on the accent, which in
      // dark is #A86BDC: white there is 3.62:1, so dark takes the panel ink like the root theme.
      // The agent's own filled control (Button `intent: agentiko`) paints the brand gradient and
      // its white label in Button.module.css, which this does not reach.
      Button: { primaryColor: mode === 'dark' ? colorDark.panelbg : ap.onFill, primaryShadow: 'none' },
    },
  }
}

export const KRATEO_SEMANTIC_DARK: Record<string, string> = {
  'color-background-base': '#07050C',
  'color-background-surface': '#120E1A',
  'color-background-elevated': '#1C1626',
  'color-background-selected': 'rgba(158, 0, 255, 0.18)',
  'color-background-hover': 'rgba(255, 255, 255, 0.06)',
  'color-border-subtle': '#2A2238',
  'color-border-strong': '#3A3148',
  // A form control's own edge (a Checkbox, a Radio): 3:1 on the panel, the page and the elevated
  // surface (WCAG 1.4.11). `border-*` above stay the hairlines of cards and dividers.
  'color-border-control': '#6E6785',
  'color-border-focus': '#C27AFF',
  'color-text-default': '#FFFFFF',
  'color-text-secondary': '#A39DB5',
  'color-text-muted': '#76708A',
  'color-text-inverse': '#141414',
  'color-text-link': '#CF94FF',
  'color-text-link-hover': '#E2C4FF',
  'color-action-primary': '#C27AFF',
  'color-action-primary-hover': '#CF94FF',
  'color-action-primary-active': '#B35CFF',
  'color-action-on-primary': '#141414',
  'color-nav-background': '#000000',
  'color-agent-signal': '#E8FF00',
  'color-agent-signal-fill': '#E8FF00',
  'color-agent-on-signal': '#141414',
  'color-status-success': '#00D690',
  'color-status-success-subtle': '#003323',
  'color-status-success-border': '#00744E',
  'color-status-success-text': '#3EE0A6',
  'color-status-warning': '#FFAA00',
  'color-status-warning-subtle': '#3D2900',
  'color-status-warning-border': '#8A5C00',
  'color-status-warning-text': '#FFC240',
  'color-status-error': '#F84C4C',
  'color-status-error-subtle': '#401010',
  'color-status-error-border': '#8F2424',
  'color-status-error-text': '#F97A7A',
  // Info is the desaturated slate (T8), not the brand blue: information must not look clickable.
  'color-status-info': '#8496AD',
  'color-status-info-subtle': '#151A22',
  'color-status-info-border': '#45546A',
  'color-status-info-text': '#A9B6C7',
  ...agentikoSemantic('dark'),
}

export const KRATEO_SEMANTIC_LIGHT: Record<string, string> = {
  'color-background-base': '#F7F6FB',
  'color-background-surface': '#FFFFFF',
  'color-background-elevated': '#FFFFFF',
  'color-background-selected': '#F4EEFF',
  'color-background-hover': 'rgba(34, 19, 207, 0.05)',
  'color-border-subtle': '#E5E2F0',
  'color-border-strong': '#CBC6DD',
  // A form control's own edge (a Checkbox, a Radio): 3:1 on the panel and the page (WCAG 1.4.11).
  // `border-*` above stay the hairlines of cards and dividers.
  'color-border-control': '#857F99',
  'color-border-focus': '#9E00FF',
  'color-text-default': '#141414',
  'color-text-secondary': '#5E5873',
  'color-text-muted': '#8A849E',
  'color-text-inverse': '#FFFFFF',
  'color-text-link': '#8700DB',
  'color-text-link-hover': '#7200B8',
  'color-action-primary': '#9E00FF',
  'color-action-primary-hover': '#8700DB',
  'color-action-primary-active': '#7200B8',
  'color-action-on-primary': '#FFFFFF',
  'color-nav-background': '#141414',
  'color-agent-signal': '#879500',
  'color-agent-signal-fill': '#E8FF00',
  'color-agent-on-signal': '#141414',
  'color-status-success': '#009765',
  'color-status-success-subtle': '#E3FBF2',
  'color-status-success-border': '#7DEBC2',
  'color-status-success-text': '#00744E',
  'color-status-warning': '#FFAA00',
  'color-status-warning-subtle': '#FFF6E0',
  'color-status-warning-border': '#FFD87F',
  'color-status-warning-text': '#8A5C00',
  'color-status-error': '#DE3B3B',
  'color-status-error-subtle': '#FEECEC',
  'color-status-error-border': '#FBA6A6',
  'color-status-error-text': '#B92F2F',
  // Info is the desaturated slate (T8), not the brand blue: information must not look clickable.
  'color-status-info': '#5F7285',
  'color-status-info-subtle': '#EEF1F5',
  'color-status-info-border': '#B4C0CC',
  'color-status-info-text': '#52647A',
  ...agentikoSemantic('light'),
}

// Series 01 is `blue`, the Agentiko blue (tint in dark), so a colorMap naming `blue` and an
// auto-assigned first series agree (frontend#805). Series 04 takes the retired Krateo blue: the
// violet it held sat 20 to 29 ΔE from the new series 01 (13 to 21 under protanopia); the Krateo
// blue keeps the first five series as far apart as before in light.
export const KRATEO_CHART_DARK: Record<string, string> = {
  'chart-cat-01': '#9C8FFF',
  'chart-cat-02': '#FFAA00',
  'chart-cat-03': '#00D690',
  'chart-cat-04': '#11B2E2',
  'chart-cat-05': '#F84C4C',
  'chart-cat-06': '#2CC5B9',
  'chart-cat-07': '#E060A8',
  'chart-cat-08': '#AEC000',
  'chart-cat-09': '#8496AD',
  'chart-cat-10': '#A0A0A0',
  'chart-seq-1': '#043F5F',
  'chart-seq-2': '#05629A',
  'chart-seq-3': '#0A7194',
  'chart-seq-4': '#0E93BB',
  'chart-seq-5': '#2FBFE6',
  'chart-seq-6': '#5CCDEB',
  'chart-seq-7': '#8FDDF2',
  'chart-div-1': '#F84C4C',
  'chart-div-2': '#C4504B',
  'chart-div-3': '#7A4441',
  'chart-div-4': '#414141',
  'chart-div-5': '#2A6076',
  'chart-div-6': '#1A89AE',
  'chart-div-7': '#11B2E2',
}

export const KRATEO_CHART_LIGHT: Record<string, string> = {
  'chart-cat-01': '#2213CF',
  'chart-cat-02': '#DB9200',
  'chart-cat-03': '#009765',
  'chart-cat-04': '#0E93BB',
  'chart-cat-05': '#DE3B3B',
  'chart-cat-06': '#0E9488',
  'chart-cat-07': '#C13B7E',
  'chart-cat-08': '#879500',
  'chart-cat-09': '#5F7285',
  'chart-cat-10': '#7A7A7A',
  'chart-seq-1': '#E6F7FC',
  'chart-seq-2': '#C2ECF8',
  'chart-seq-3': '#8FDDF2',
  'chart-seq-4': '#5CCDEB',
  'chart-seq-5': '#2FBFE6',
  'chart-seq-6': '#0E93BB',
  'chart-seq-7': '#05629A',
  'chart-div-1': '#B92F2F',
  'chart-div-2': '#DE3B3B',
  'chart-div-3': '#F97A7A',
  'chart-div-4': '#E1E3E8',
  'chart-div-5': '#5CCDEB',
  'chart-div-6': '#0E93BB',
  'chart-div-7': '#05629A',
}

export const tokens = { color, elevation, motion, radius, spacing, typography } as const

/**
 * A canonical type role in px, for antd tokens that take a number (`text-h3` → 22), and for a
 * component that must reason about the size its own text renders at (FlowChart's architecture
 * graph keeps its cards above the type floor). One scale (T3).
 */
export const textPx = (role: string): number => Number.parseInt(KRATEO_BASE[`text-${role}`], 10)

const controlBorder = (mode: ThemeMode): string => (mode === 'dark' ? KRATEO_SEMANTIC_DARK : KRATEO_SEMANTIC_LIGHT)['color-border-control']

/** Per-component overrides. Tight density (32px controls), v2 radii, near-flat cards. */
const buildComponents = (palette: Record<keyof typeof color, string>, mode: ThemeMode): ThemeConfig['components'] => ({
  // T2 feedback group. Alert and Badge restate what compactAlgorithm already derives.
  Alert: { defaultPadding: `${spacing.xs}px ${spacing.smd}px`, withDescriptionIconSize: 20, withDescriptionPadding: `${spacing.md}px ${spacing.md}px` },
  // WCAG AA, the Button's rule: an avatar's initials are `colorTextLightSolid` on its fill. In dark
  // the photo-less default fill (the dark `colorTextPlaceholder`, #8C86A0) is a light tint: white
  // 3.48:1, dark ink 5.47:1. Light keeps antd's white (5.60:1 on #6A6480). A List row's icon disc
  // wears a CR's colour instead and picks its ink per fill (palette.ts inkOnFill).
  Avatar: mode === 'dark' ? { colorTextLightSolid: palette.panelbg } : {},
  Badge: { dotSize: 5, indicatorHeight: 18, indicatorHeightSM: 12, statusSize: 5, textFontSize: textPx('label-xs'), textFontSizeSM: textPx('label-xs') },
  // T2 display group. Breadcrumb also themes the shell's own Breadcrumb (components/Breadcrumb).
  Breadcrumb: { iconFontSize: textPx('caption'), separatorMargin: spacing.xs },
  // WCAG AA: a solid fill's label is `colorTextLightSolid` (antd's `primaryColor` defaults to it).
  // The primary button is antd's own solid in both modes. Light keeps antd's white on the violet
  // (5.39:1); in dark antd paints the #C27AFF seed as #A86BDC, where white is 3.62:1 and the panel
  // ink 5.26:1, so dark flips to the ink. The hover and pressed fills are set on the theme tokens
  // below; tokens.contrast.test.ts pins every state.
  Button: { borderRadius: radius.md, controlHeight: 32, fontWeight: typography.weight.bold, primaryShadow: 'none', ...(mode === 'dark' ? { colorTextLightSolid: palette.panelbg } : {}) },
  Card: { borderRadiusLG: radius.lg, boxShadowTertiary: mode === 'dark' ? elevationDark.sm : elevation.sm, paddingLG: 14 },
  // T2 form controls. The compactAlgorithm derives controlHeight 28, controlHeightLG 35 and
  // controlHeightSM 21 from our 32; Input/Select/DatePicker/Button restore 32 explicitly, and the
  // controls below did not, so they sat 4px short of their neighbours or landed on fractional px.
  // Checkbox and Switch restate what they already render, so the values are ours to move.
  // An unticked box is drawn by its border alone, so the border is the control-edge token (3:1),
  // not the card hairline `colorBorder` (1.28:1 on white, WCAG 1.4.11).
  Checkbox: { borderRadiusSM: radius.md, colorBorder: controlBorder(mode), controlInteractiveSize: 14 },
  // The ColorPicker's trigger sits in a form row beside Input (32 px, radius md), so it takes the same.
  ColorPicker: { borderRadius: radius.md, controlHeight: 32 },
  // A field at rest is found by its frame alone, on a card as on the page, so Input, InputNumber, Select and
  // DatePicker take the control-edge token too (WCAG 1.4.11): the hairline is 1.28:1 on white, 1.55:1 in dark.
  DatePicker: { borderRadius: radius.md, colorBorder: controlBorder(mode), controlHeight: 32 },
  // T2 layout group: Divider and Flex restate what compactAlgorithm already derives (margins 16/8/4,
  // gaps 4/8/16), so the values are ours to move rather than a side effect of the algorithm.
  // titleMarginBottom was 18 (antd's 20, compacted) — off the spacing scale. Nearest step: md.
  // colonMarginLeft 0: the label's colon stands against the label ("Watches:"), in English and Italian alike; it was 4, a space before it.
  Descriptions: { colonMarginLeft: 0, colonMarginRight: spacing.xs, itemPaddingBottom: spacing.sm, itemPaddingEnd: spacing.sm, titleMarginBottom: spacing.md },
  Divider: { margin: spacing.sm, marginLG: spacing.md, textPaddingInline: '1em', verticalMarginInline: spacing.xs },
  Drawer: { paddingLG: spacing.lg },
  // The overflow menu (Dropdown widget): its popup's vertical padding on the spacing scale.
  Dropdown: { paddingBlock: spacing.xs },
  // `gap: small | middle | large` reads paddingXS / padding / paddingLG, not the flexGap* tokens.
  Flex: { padding: spacing.sm, paddingLG: spacing.md, paddingXS: spacing.xs },
  // T2: Form density, on the scale. itemMarginBottom restates antd's compact default (16) so it is
  // ours to move. verticalLabelPadding is the 6px label gap SchemaFields' `.field` CSS asked for and
  // never got: antd's own vertical-label rule out-specified it, so every label rendered at antd's 4.
  // From the theme it applies everywhere (4 → 6 for every vertical label, schema-driven or not).
  Form: { itemMarginBottom: spacing.md, verticalLabelPadding: `0 0 ${spacing.xsm}px` },
  // The preview toolbar's icons, at body-text size.
  Image: { previewOperationSize: textPx('body') },
  Input: { borderRadius: radius.md, colorBorder: controlBorder(mode), controlHeight: 32 },
  // Was 28 — an InputNumber beside an Input in the same form was 4px shorter.
  InputNumber: { borderRadius: radius.md, colorBorder: controlBorder(mode), controlHeight: 32 },
  // antd's defaults here are off-brand and off-grid: headerBg/siderBg are its navy #001529, the
  // header is 56px tall with `0 43.75px` padding, the footer `21px 43.75px`. Layout.module.css
  // repaints the regions it classes, but antd's own rules still apply underneath (the header's
  // line-height was 56px inside a 64px box). Now the theme says what the CSS says.
  Layout: {
    bodyBg: palette.background,
    footerPadding: `${spacing.md}px ${spacing.xl}px`,
    headerBg: palette.panelbg,
    headerHeight: layout.headerHeight,
    headerPadding: `0 ${spacing.md}px`,
    siderBg: palette.panelbg,
    // The collapse trigger sits at the foot of the black rail (T11): antd's default is its navy.
    triggerBg: mode === 'dark' ? '#000000' : '#141414',
    triggerColor: '#FFFFFF',
  },
  List: { borderRadiusLG: radius.lg },
  // Sidebar nav density: 36px rows (issue #80 §0.5), which Menu.module.css no longer overrides, so
  // this token IS the row height. The rows have no side margin (Menu.module.css spans them across
  // the Sider body), so antd is told so: it subtracts `itemMarginInline` when it centres an icon in
  // the collapsed rail, and with its default the icons sat 3px left of the rail's centre.
  Menu: { fontSize: 13, itemBorderRadius: radius.md, itemHeight: 36, itemMarginBlock: 0, itemMarginInline: 0, itemPaddingInline: 9, subMenuItemBorderRadius: radius.md },
  Modal: { borderRadiusLG: radius.xl },
  Progress: { defaultColor: palette.green },
  // Was 28 — `optionType: button` radios sat 4px short of a Button in the same row.
  Radio: { colorBorder: controlBorder(mode), controlHeight: 32, radioSize: 14 },
  // Result's title was 20px, a size the one type scale does not have (T3). Nearest role: h3 (22).
  // Reaches every Result: Page404, Auth, the widget error states, empty builders.
  Result: { extraMargin: `${spacing.md}px 0 0 0`, subtitleFontSize: textPx('caption'), titleFontSize: textPx('h3') },
  // T2: the form-control rule. compactAlgorithm makes controlHeight 28, so a Segmented beside a
  // Select or a Button in a toolbar sat 4px short; restored to 32 as they are. The track's inset
  // restates antd's own 2 (lineWidthBold) on the scale, so it is ours to move. antd paints the track
  // `colorBgLayout`, the page's own background, so on a page the segments read as loose text; the
  // track takes the table header's tint, which stands off both the page and a card, in both modes.
  // In dark antd's selected segment is colorBgElevated, the same violet-black as that track, so the
  // choice vanished; it takes the border tone, one step up, as the Table's rules do.
  Segmented: { controlHeight: 32, trackBg: palette.lightgray, trackPadding: spacing.xxs, ...(mode === 'dark' ? { itemSelectedBg: palette.border } : {}) },
  Select: { borderRadius: radius.md, colorBorder: controlBorder(mode), controlHeight: 32 },
  // Was 8.75 / 10.5 (controlHeightLG / 4, controlHeightSM / 2). Whole pixels, antd's own pair.
  Slider: { controlSize: 10, handleSize: 10, handleSizeHover: 12 },
  // T2: the bar's grip and hit area on the scale, a little larger than antd's (24 on 8, was 20 on 6),
  // and in the border tone: antd's translucent colorFill grip vanished on a card in both modes.
  Splitter: { colorFill: palette.border, splitBarDraggableSize: spacing.lg, splitTriggerSize: spacing.sm },
  Statistic: { contentFontSize: 31, titleFontSize: 13 },
  // WCAG AA, the Button's rule: the current step's number is `colorTextLightSolid` on the painted
  // primary. In dark antd paints the primary #A86BDC (its dark algorithm moves the #C27AFF seed),
  // where white is 3.62:1 and dark ink 5.26:1. Done and upcoming steps keep their own tinted
  // styling. A current step whose status is `error` sits on the dark `colorError` (#D64444), which
  // fails under either ink (white 4.40:1, dark ink 4.32:1) with the stock seed; the dark theme's error
  // seed (colorDark.error, #FF7A7A) now derives a lighter red and that pair is measured in tokens.contrast.test.ts.
  Steps: { iconSize: 28, ...(mode === 'dark' ? { colorTextLightSolid: palette.panelbg } : {}) },
  Switch: { handleSize: 16, trackHeight: 20 },
  // #72 §0.5 + #76 table cell padding: the reporters found the rows too TIGHT (Incidents + Alerts,
  // both `size: small`) and asked to INCREASE the vertical padding to the portal's spacing scale.
  // Nearly every portal Table is `size: small` → antd pads it with `cellPaddingBlockSM`, so that is
  // the effective lever; raised 6→8 (spacing.sm). `cellPaddingBlock` (default size) also raised to
  // spacing.md (16) per the issue text (shared token; the portal has no default-size table today).
  // Middle (settings) tables keep antd's cellPaddingBlockMD.
  Table: { borderColor: palette.border, borderRadiusLG: radius.lg, cellPaddingBlock: 16, cellPaddingBlockSM: 8, headerBg: palette.lightgray, headerBorderRadius: radius.lg, headerColor: palette.gray, rowHoverBg: palette.light },
  Tabs: { horizontalItemGutter: 24 },
  Tag: { borderRadiusSM: radius.sm },
  // T2: Timeline item rhythm and rail. antd 6 derives `itemPaddingBottom` as `padding * 1.25`
  // (timeline/style/index.js), so it lands OFF the spacing scale whatever padding resolves to —
  // 20 from antd's 16, 15 from a compacted 12. Pinning it to md puts the gap between items on the
  // scale and makes it ours to move. `tailColor` defaults to antd's translucent `colorSplit`;
  // taking the same border token Table's `borderColor` already takes means the rail reads as the
  // same divider as every other one, in both modes, instead of a second kind of hairline.
  Timeline: { itemPaddingBottom: spacing.md, tailColor: palette.border },
  // T2: Tree row height. antd derives `titleHeight` from controlHeightSM, which compactAlgorithm
  // turns into 21 — off the spacing scale, and the node's icon and switcher are sized from it too.
  // Pinned to lg (24, antd's own uncompacted value). Reaches every antd Tree: the Tree widget and
  // the Page Builder's object tree, whose rows were the same 21.
  Tree: { titleHeight: spacing.lg },
  // T3: antd's headings were all off the one type scale (compacted: 32/26/20/16/14). A page title
  // rendered at 32px from PageHeader or `level: 1`, and at 26px from a strong Paragraph — one role,
  // two sizes, neither on the scale. One role, one size: a page title is h2 (30), and the lower
  // levels take the nearest role (a heading never drops below body text). Scoped to Typography so
  // no other component that reads the global heading tokens moves with it.
  Typography: { fontSizeHeading1: textPx('h2'), fontSizeHeading2: textPx('h3'), fontSizeHeading3: textPx('h3'), fontSizeHeading4: textPx('h4'), fontSizeHeading5: textPx('body') },
  // Was 89.25 (controlHeightLG × 2.55). Whole pixels.
  Upload: { pictureCardSize: 88 },
})

/**
 * antd's text tokens, per mode (C1, WCAG 1.4.3). With only `colorTextBase` set, antd derives the
 * rest as see-through blends of it (65 / 45 / 25 % alpha), and those blends failed AA: secondary
 * text measured 2.95:1 in light mode, placeholders 1.74:1 (light) and 2.19:1 (dark). The derived
 * tiers point at the palette's own text roles instead, which tokens.contrast.test.ts pins on every
 * surface: secondary and description text → `gray`, tertiary, quaternary and placeholder → `faint`.
 * Inside antd, `colorTextLabel` follows `colorTextSecondary`, and `colorTextDisabled` and
 * `colorIcon` follow the quaternary / tertiary tier, so they land on `faint` too (disabled text
 * still equals placeholder text, as in antd's own derivation).
 */
const textTokens = (palette: Record<keyof typeof color, string>) => ({ colorTextBase: palette.text, colorTextDescription: palette.gray, colorTextSecondary: palette.gray, colorTextPlaceholder: palette.faint, colorTextQuaternary: palette.faint, colorTextTertiary: palette.faint })

/**
 * The light theme's info, success and warning SURFACES (an Alert's fill and frame). antd derives them from the
 * seed, and all three light seeds are dark text-grade inks (`info` the slate #5F7285, `success` the AA text
 * green #00744E, `warning` the AA text amber #8A5C00): the fills came out a muddy grey rgb(185 192 196), a dull grey-green and an olive #C9C6B5, heavier than
 * the content, while an error banner derives a clean pale red (UX audit ALRT-1). Info is the pale tint
 * of its own slate with a darker frame of the same hue; success and warning are their tokens' own subtle fill
 * and border. The dark theme derives well and is left to antd. Pinned in alertSurfaces.test.ts.
 */
const lightStatusSurfaces = { colorInfoBg: tintOf(color.info, 0.1, color.panelbg), colorInfoBorder: tintOf(color.info, 0.35, color.panelbg), colorSuccessBg: KRATEO_SEMANTIC_LIGHT['color-status-success-subtle'], colorSuccessBorder: KRATEO_SEMANTIC_LIGHT['color-status-success-border'], colorWarningBg: KRATEO_SEMANTIC_LIGHT['color-status-warning-subtle'], colorWarningBorder: KRATEO_SEMANTIC_LIGHT['color-status-warning-border'] }

/** Light antd theme (brand v2 blue). compactAlgorithm = the instrument-density pass. */
export const lightTheme: ThemeConfig = withSelectedEntry({
  algorithm: [antdAlgorithms.defaultAlgorithm, antdAlgorithms.compactAlgorithm],
  token: {
    borderRadius: radius.md,
    boxShadow: elevation.md,
    boxShadowSecondary: elevation.lg,
    colorBgBase: color.background,
    colorBgContainer: color.panelbg,
    colorBgElevated: color.light,
    colorBgLayout: color.background,
    colorBorder: color.border,
    colorBorderSecondary: '#CBC6DD',
    colorError: color.error,
    colorInfo: color.info,
    colorLink: '#8700DB',
    colorPrimary: color.primary,
    // antd derives the hover step #B429FF, lighter than the violet: white on it is 4.47:1, under AA
    // for a primary button's label. The brand's own hover step is darker, #8700DB (6.88:1).
    colorPrimaryHover: KRATEO_SEMANTIC_LIGHT['color-action-primary-hover'],
    colorSuccess: color.success,
    ...textTokens(color),
    colorWarning: color.warning,
    ...lightStatusSurfaces,
    colorWhite: color.light,
    controlHeight: 32,
    fontFamily: typography.family,
    motionDurationMid: motion.mid,
    motionDurationSlow: motion.slow,
  },
  components: buildComponents(color, 'light'),
}, KRATEO_SEMANTIC_LIGHT, color)

/** Dark antd theme (brand v2 blue) — antd dark + compact + Krateo-blue / status overrides. */
export const darkTheme: ThemeConfig = withSelectedEntry({
  algorithm: [antdAlgorithms.darkAlgorithm, antdAlgorithms.compactAlgorithm],
  token: {
    borderRadius: radius.md,
    boxShadow: elevationDark.md,
    boxShadowSecondary: elevationDark.lg,
    colorBgBase: colorDark.background,
    colorBgContainer: colorDark.panelbg,
    colorBgElevated: colorDark.light,
    colorBgLayout: colorDark.background,
    colorBorder: colorDark.border,
    colorBorderSecondary: colorDark.line,
    // The SEED: antd's dark algorithm paints colorError from it, and from the stock #F84C4C it painted
    // #D64444, 4.32:1 on the panel and 3.88:1 on a danger Tag's tint, under AA for a danger button's
    // label. From #FF7A7A it paints #DC6B6B: 5.76:1 and 4.97:1.
    colorError: colorDark.error,
    colorInfo: colorDark.info,
    colorLink: '#CF94FF',
    colorPrimary: colorDark.primary,
    // antd derives the pressed step #8556AD, darker than the painted #A86BDC: the panel ink on it is
    // 3.56:1, under AA for a primary button's label. The brand's own pressed step, #B35CFF, gives 5.34:1.
    colorPrimaryActive: KRATEO_SEMANTIC_DARK['color-action-primary-active'],
    colorSuccess: colorDark.success,
    ...textTokens(colorDark),
    colorWarning: colorDark.warning,
    controlHeight: 32,
    fontFamily: typography.family,
    motionDurationMid: motion.mid,
    motionDurationSlow: motion.slow,
    // THE BLUE PRESET RAMPS, SEEDED FROM THE DARK PALETTE. antd's dark algorithm builds each preset
    // colour's ramp from its seed, and a preset Tag paints `<color>7` ink on a `<color>1` fill. The
    // stock seeds (#1677FF, #2F54EB) are tuned for a white ground; on this one the ink came out
    // #3C89E8 on #111A2C (4.91:1, `blue`) and #5273E0 on #131629 (4.16:1, `geekblue`, below AA),
    // which is why "data" in the object tree and the "Publishes to" chip read faint in the dark
    // theme. Seeded from the brand blues instead they measure 7.16:1 and 7.91:1. Dark only: the
    // light theme keeps antd's stock ramps. Pinned by tokens.contrast.test.ts. (`geekblue` was
    // seeded from the old blue primary; the violet primary would make it purple, so it keeps
    // Krateo Blue's dark value as its own seed.)
    blue: colorDark.blue,
    geekblue: '#2FBFE6',
  },
  components: buildComponents(colorDark, 'dark'),
}, KRATEO_SEMANTIC_DARK, colorDark)

/** Back-compat alias (was the single light theme). */
export const antdTheme = lightTheme

/**
 * Everything the portal paints from a tenant's primary colour, derived in ONE place from the seed:
 * antd's own algorithm gives the hover, pressed, link and tint steps (the same ones the default
 * brand's theme gets, minus the brand-specific hand-picked overrides), and the ink on the fill is
 * whichever of white / the dark panel ink reads better on the painted primary. `antd` feeds the
 * ConfigProvider, `vars` the `:root` custom properties the CSS modules read, so a Button, a Menu's
 * selected row, a Steps or a focus ring can never disagree about what the primary is.
 * Returns undefined for a value that is not a colour (the theme then stays the default brand).
 */
export const derivePrimary = (seed: string, mode: ThemeMode): { antd: NonNullable<ThemeConfig['token']>; ink: string; repaint?: Record<string, string>; text: string; vars: Record<string, string> } | undefined => {
  try {
    // Throws on anything but a hex / rgb() colour, which antd would derive greys from.
    contrastRatio(seed, '#FFFFFF')
    const base = mode === 'dark' ? antdAlgorithms.darkAlgorithm : antdAlgorithms.defaultAlgorithm
    const dt = antdAlgorithms.getDesignToken({ algorithm: [base, antdAlgorithms.compactAlgorithm], token: { colorPrimary: seed } })
    const links = primaryLinks(seed, dt, base, mode === 'dark' ? colorDark : color)
    return {
      ...links.result,
      vars: {
        '--accentSoft-color': `color-mix(in srgb, ${seed} 18%, transparent)`,
        '--krateo-color-action-on-primary': links.result.ink,
        '--krateo-color-action-primary': seed,
        '--krateo-color-action-primary-active': dt.colorPrimaryActive,
        '--krateo-color-action-primary-hover': dt.colorPrimaryHover,
        '--krateo-color-background-selected': dt.colorPrimaryBg,
        '--krateo-color-border-focus': seed,
        ...links.vars,
        '--krateo-nav-item-selected-bar': seed,
        '--menuitembg-color': `color-mix(in srgb, ${seed} 16%, transparent)`,
        '--primary-color': seed,
      },
    }
  } catch {
    return undefined
  }
}

/**
 * Resolve the antd theme for a mode. With a tenant `primary` the primary-derived tokens come from
 * that seed through antd's algorithm (the default brand's hand-picked hover / pressed / ink steps
 * belong to the default violet only); without one this is exactly the stock light or dark theme.
 */
export const getAntdTheme = (mode: ThemeMode, primary?: string): ThemeConfig => {
  const stock = mode === 'dark' ? darkTheme : lightTheme
  const derived = primary ? derivePrimary(primary, mode) : undefined
  if (!derived) { return stock }
  const { colorPrimaryActive: _a, colorPrimaryHover: _h, ...token } = stock.token ?? {}
  const onFill = { colorTextLightSolid: derived.ink }
  return {
    ...stock,
    components: {
      ...stock.components,
      Button: { ...stock.components?.Button, ...onFill },
      Steps: { ...stock.components?.Steps, ...onFill },
    },
    token: { ...token, ...derived.antd },
  }
}

/** The sidebar rail's default colour (cssVariables emits it as both gradient stops) in `mode`. */
export const navRailBackground = (mode: ThemeMode): string =>
  (mode === 'dark' ? KRATEO_SEMANTIC_DARK : KRATEO_SEMANTIC_LIGHT)['color-nav-background']

/** Inject every token as a CSS custom property on `:root` for the given mode. */
export const cssVariables = (mode: ThemeMode = 'light') => {
  const root = document.documentElement
  const palette = mode === 'dark' ? colorDark : color
  const elevationSet = mode === 'dark' ? elevationDark : elevation

  // Legacy `--*-color` / `--spacing-*` / … aliases (kept so existing component CSS works; the
  // migration of component CSS to `--krateo-*` is a follow-up per issue #49 §2).
  Object.entries(palette).forEach(([key, value]) => root.style.setProperty(`--${key}-color`, value))
  Object.entries(spacing).forEach(([key, value]) => root.style.setProperty(`--spacing-${key}`, `${value}px`))
  Object.entries(radius).forEach(([key, value]) => root.style.setProperty(`--radius-${key}`, `${value}px`))
  Object.entries(elevationSet).forEach(([key, value]) => root.style.setProperty(`--elevation-${key}`, value))
  Object.entries(motion).forEach(([key, value]) => root.style.setProperty(`--motion-${key}`, value))
  Object.entries(typography.weight).forEach(([key, value]) => root.style.setProperty(`--font-weight-${key}`, `${value}`))
  root.style.setProperty('--font-family', typography.family)
  root.style.setProperty('--font-display', typography.display)
  root.style.setProperty('--font-mono', typography.mono)
  // #86 §0.10: shared app-chrome header height (main header + Agentiko rail header).
  root.style.setProperty('--header-h', `${layout.headerHeight}px`)
  root.style.setProperty('--header-icon-size', `${layout.headerIconSize}px`)

  // Canonical Brand v2 `--krateo-*` tokens (issue #49 §1.2–1.5): base (mode-independent) +
  // mode-aware semantic + chart. `data-theme` is set by ThemeModeContext; these are emitted
  // imperatively so a tenant Theme CR can re-emit overrides at runtime.
  const krateoSemantic = mode === 'dark' ? KRATEO_SEMANTIC_DARK : KRATEO_SEMANTIC_LIGHT
  const krateoChart = mode === 'dark' ? KRATEO_CHART_DARK : KRATEO_CHART_LIGHT
  Object.entries(KRATEO_BASE).forEach(([key, value]) => root.style.setProperty(`--krateo-${key}`, value))
  Object.entries(krateoSemantic).forEach(([key, value]) => root.style.setProperty(`--krateo-${key}`, value))
  Object.entries(krateoChart).forEach(([key, value]) => root.style.setProperty(`--krateo-${key}`, value))

  // Sidebar rail — black in both modes (T11, the Agentiko style): the brand's own pairing of
  // black and violet, and what lets the lilac Krateo logo read. Light mode's rail is the near-
  // black ink #141414 (pure black against the pale canvas reads as a hole); dark mode's is true
  // black, one step below its violet-black canvas. Nav text is light in both. A tenant Theme CR's
  // custom.sidebar still overrides the rail at runtime (inline style wins), and
  // navGradient()/navGradientFrom() stay exported as the opt-in helper for a tenant rail that
  // tracks a custom colorPrimary. The LOGIN marketing panel uses --menubgstart/end (the brand
  // gradient), not these.
  const railBg = krateoSemantic['color-nav-background']
  root.style.setProperty('--krateo-nav-gradient-start', railBg)
  root.style.setProperty('--krateo-nav-gradient-end', railBg)
  // --krateo-nav-* are emitted with KRATEO_BASE above; the legacy item alias is the only extra.
  root.style.setProperty('--menuitem-color', sidebarNav.item)
}
