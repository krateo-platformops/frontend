import type { CSSProperties } from 'react'

import { color, colorDark, type ThemeMode } from './tokens'

/**
 * The code highlighter's colours (react-syntax-highlighter), one theme for every code block: the
 * YAML viewer, the YAML block of a review, the builder previews and the schema editor. The package
 * ships fixed palettes (lightfair, atom-one-dark) that are outside `color` / `colorDark`, so a
 * tenant's theme and the AA pins never reached them: lightfair's blue values and #444 line numbers
 * failed axe on the light viewer. Every role here is a palette token, so the pair is the one
 * tokens.contrast.test.ts already pins on the panel and the page, and syntaxTheme.test.ts pins the
 * roles on the grounds a block is drawn over.
 *
 * Roles: a YAML key is `blue`, a string `green`, a number or a boolean `orange` (the warning ink),
 * a comment and the line numbers `faint`, punctuation and anchors `gray`.
 */
export type SyntaxRole = 'attr' | 'comment' | 'literal' | 'plain' | 'punctuation' | 'string'

export const syntaxRoleColors = (mode: ThemeMode): Record<SyntaxRole, string> => {
  const palette = mode === 'dark' ? colorDark : color
  return {
    attr: palette.blue,
    comment: palette.faint,
    literal: palette.orange,
    plain: palette.text,
    punctuation: palette.gray,
    string: palette.green,
  }
}

type SyntaxStyle = Record<string, CSSProperties>

/** The highlighter `style` prop for a mode. Block backgrounds are drawn by the host's own CSS. */
export const syntaxTheme = (mode: ThemeMode): SyntaxStyle => {
  const roles = syntaxRoleColors(mode)
  const palette = mode === 'dark' ? colorDark : color
  return {
    // `comment` is also the class of a numbered line's number.
    comment: { color: roles.comment },
    hljs: { background: palette.panelbg, color: roles.plain, display: 'block', overflowX: 'auto', padding: '0.5em' },
    'hljs-attr': { color: roles.attr },
    'hljs-attribute': { color: roles.attr },
    'hljs-bullet': { color: roles.punctuation },
    'hljs-comment': { color: roles.comment },
    'hljs-keyword': { color: roles.attr },
    'hljs-literal': { color: roles.literal },
    'hljs-meta': { color: roles.punctuation },
    'hljs-number': { color: roles.literal },
    'hljs-string': { color: roles.string },
    'hljs-symbol': { color: roles.string },
    'hljs-title': { color: roles.attr },
    'hljs-type': { color: roles.attr },
  }
}
