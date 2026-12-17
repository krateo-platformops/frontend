/**
 * The sections rail follows the FORM's width, not the screen's. A form with sections in a narrow page
 * column (a span-10 Col at 1280 is about 480px) used to keep its 210px rail and squeeze the fields to
 * ~150px; now the rail drops for the sections select below the width where the rail and a usable field
 * column cannot both fit.
 *
 * jsdom applies no stylesheet and has no container queries, so this reads the module's rules: where the
 * threshold is, that it is what the sizes of the two columns add up to, and what moved under it. The
 * render at 480 and 1000, light and dark, is e2e/formRailContainer.spec.ts.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { spacing } from '../../theme/tokens'

const css = readFileSync(join(__dirname, 'Form.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const rule = (selector: string, within = css): string => {
  const found = [...within.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((match) => match[1].trim() === selector)
  return found?.[2] ?? ''
}
const px = (declaration: RegExp, text: string): number => {
  const match = declaration.exec(text)
  expect(match, `${declaration} in ${text}`).not.toBeNull()
  return Number(match?.[1])
}

describe('the sections rail is a container query', () => {
  const at = css.indexOf('@container rail (width <')
  const threshold = px(/@container rail \(width < (\d+)px\)/, css)
  const block = css.slice(at, css.indexOf('@media', at))

  it('is measured on the framed form, whose width is its parent\'s', () => {
    const framed = rule('.formFramed')
    expect(framed).toMatch(/container-name:\s*rail;/)
    expect(framed).toMatch(/container-type:\s*inline-size;/)
    expect(framed).toMatch(/width:\s*100%;/)
  })

  it('drops where the rail and the narrowest usable input stop fitting together', () => {
    const rail = px(/flex:\s*0 0 (\d+)px;/, rule('.secNav'))
    // the card: its border, and the padding either side (`padding: lg xl` = 24 / 32)
    const border = 2
    const cardPadding = 2 * spacing.xl
    // the field's own inset inside a card body, as measured: a 232px body gives its input 198
    const fieldInset = 34
    // the narrowest input the form already accepts: each of two paired fields at the pairing threshold
    const pairing = px(/@container \(width < (\d+)px\)/, css)
    const narrowestInput = (pairing - spacing.md) / 2 - fieldInset
    expect(narrowestInput).toBe(198)
    expect(rail + spacing.xl + border + cardPadding + fieldInset + narrowestInput).toBe(threshold)
    expect(threshold).toBe(540)
  })

  it('the rail rules moved under it from the phone media query: stack, select for rail, full-width cards', () => {
    expect(rule('.sectioned', block)).toMatch(/flex-direction:\s*column;/)
    expect(rule('.secNav', block)).toMatch(/display:\s*none;/)
    expect(rule('.secPhone', block)).toMatch(/display:\s*block;/)
    expect(rule('.secBody', block)).toMatch(/max-width:\s*none;/)
    const phone = css.slice(css.indexOf('@media (width <= 575px)', at))
    expect(phone).not.toMatch(/\.secNav\s*\{/)
    expect(phone).not.toMatch(/\.sectioned\s*\{/)
    // what is about the PHONE's bar stays in the media query
    expect(phone).toMatch(/\.actionLeft\s*\{/)
  })

  it('a flat form steps left by the field inset (border + padding), in a page as in a drawer, so its fields sit on the edge of its notice and button bar', () => {
    const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((match) => match[1].trim() === ':not(.secCard) > .secFields')
    expect(found?.[2]).toMatch(/margin-left:\s*calc\(-1 \* var\(--field-inset\)\);/)
    expect(css).toMatch(/--field-inset:\s*calc\(2px \+ var\(--spacing-smd\)\);/)
    expect(px(/border-left:\s*(\d+)px/, rule('.field')) + spacing.smd).toBe(14)
    expect(rule('.field')).toMatch(/padding-left:\s*var\(--spacing-smd\);/)
  })

  it('the sign-in card\'s form (brand frame, not .formFramed) is the same container, so its rail drops too', () => {
    expect(rule('.signInForm')).toMatch(/container-name:\s*rail;/)
    expect(rule('.signInForm')).toMatch(/container-type:\s*inline-size;/)
    expect(rule('.signInForm')).toMatch(/width:\s*100%;/)
  })
})
