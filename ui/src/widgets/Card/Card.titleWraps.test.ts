/**
 * A card's title wraps onto a second line when it does not fit, in both variants (heading and eyebrow): it is
 * never cut to an ellipsis ("DISPONIBILITÀ · OBIETTIVO ≥ 99,9 % S…" at 390 was). antd gives the title slot a one-line ellipsis;
 * this undoes it, and the text rule inside the title does not add one back.
 *
 * jsdom applies no stylesheet, so this reads the module's rules; the picture of it is the visual suite's.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, 'Card.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** The declarations of every rule whose selector is exactly `selector`, whatever depth it is nested at, joined. */
const declarationsOf = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const found: string[] = []
  for (const match of css.matchAll(new RegExp(`(?:^|[{};\\s])${escaped}\\s*\\{`, 'g'))) {
    const open = css.indexOf('{', match.index)
    let depth = 0
    let end = open
    for (let index = open; index < css.length; index += 1) {
      depth += css[index] === '{' ? 1 : 0
      depth -= css[index] === '}' ? 1 : 0
      if (depth === 0) {
        end = index
        break
      }
    }
    // the declarations at this rule's own level: nested rules removed
    found.push(css.slice(open + 1, end).replace(/[^{};]*\{[^{}]*\}/g, ''))
  }
  return found.join('\n')
}

describe('a card title wraps instead of being cut', () => {
  it('the text inside the title wraps, and does not clip or end in an ellipsis', () => {
    const text = declarationsOf('.text')
    expect(text).toMatch(/white-space:\s*normal;/)
    expect(text).toMatch(/overflow-wrap:\s*anywhere;/)
    expect(text).not.toMatch(/text-overflow:\s*ellipsis/)
    expect(text).not.toMatch(/white-space:\s*nowrap/)
    expect(text).not.toMatch(/overflow:\s*hidden/)
  })

  it('antd\'s own title slot is not left a one-line ellipsis', () => {
    const slot = declarationsOf('.panel :global(.ant-card-head-title)')
    expect(slot).toMatch(/white-space:\s*normal;/)
    expect(slot).toMatch(/text-overflow:\s*clip;/)
    expect(slot).toMatch(/overflow:\s*visible;/)
  })

  it('the eyebrow keeps its small mono caps: only the cutting is gone', () => {
    const eyebrow = css.slice(css.indexOf('&.eyebrow'))
    expect(eyebrow).toMatch(/text-transform:\s*uppercase;/)
    expect(eyebrow.slice(0, 600)).not.toMatch(/nowrap/)
  })
})
