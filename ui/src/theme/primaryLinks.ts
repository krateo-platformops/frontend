import { theme as antdAlgorithms } from 'antd'
import type { ThemeConfig } from 'antd'

import { contrastRatio, readableInk } from './contrast'

type Algorithm = typeof antdAlgorithms.defaultAlgorithm
type Derived = ReturnType<typeof antdAlgorithms.getDesignToken>

/**
 * The link colours of a tenant's main colour. antd's link steps are shades of the seed: of a deep seed they are deeper still on a dark
 * ground, so each is kept where it reads and lightened (or darkened) towards the text where it does not. `colorLink` is a SEED for antd:
 * its algorithm derives it again and drops the override, so what the algorithm would paint is checked too, and `repaint` holds the ones
 * to set after it (getAntdTheme).
 */
export const primaryLinks = (seed: string, derived: Derived, base: Algorithm, palette: { background: string; panelbg: string; text: string }) => {
  const grounds = [palette.panelbg, palette.background]
  const antd: NonNullable<ThemeConfig['token']> = { colorLink: derived.colorPrimaryText, colorLinkActive: derived.colorPrimaryTextActive, colorLinkHover: derived.colorPrimaryTextHover, colorPrimary: seed }
  const painted = antdAlgorithms.getDesignToken({ algorithm: [base, antdAlgorithms.compactAlgorithm], token: antd })
  const repainted: Record<string, string> = {}
  for (const name of ['colorLink', 'colorLinkActive', 'colorLinkHover'] as const) {
    const readable = readableInk(painted[name], palette.text, grounds)
    if (readable !== painted[name]) { repainted[name] = readable }
  }
  const link = readableInk(derived.colorPrimaryText, palette.text, grounds)
  const linkHover = readableInk(derived.colorPrimaryTextHover, palette.text, grounds)
  // The ink ON the filled main colour: white or the card's own dark, whichever reads better.
  const ink = contrastRatio('#FFFFFF', derived.colorPrimary) >= contrastRatio(palette.panelbg, derived.colorPrimary) ? '#FFFFFF' : palette.panelbg
  return {
    result: { antd, ink, text: link, ...(Object.keys(repainted).length > 0 ? { repaint: repainted } : {}) },
    // `--krateo-color-text-brand` is for a module's own rule that writes text in the main colour; its fills keep `--primary-color`.
    vars: { '--krateo-color-text-brand': link, '--krateo-color-text-link': link, '--krateo-color-text-link-hover': linkHover },
  }
}
