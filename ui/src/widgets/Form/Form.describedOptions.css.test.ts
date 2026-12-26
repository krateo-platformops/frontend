/**
 * The second line of a described option wraps (no cut with an ellipsis, a long name may break) and keeps its normal weight on the chosen row.
 * Read from the stylesheet: jsdom does not lay text out, and a CSS module has no computed style there.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./Form.module.css', import.meta.url), 'utf8')
const blockOf = (selector: string): string => {
  const start = css.indexOf(`\n${selector} {`)
  return css.slice(start, css.indexOf('}', start))
}

describe('the second line of a described option', () => {
  const block = blockOf('.optionDesc')

  it('wraps and may break inside a long name', () => {
    expect(block).toContain('white-space: normal')
    expect(block).toContain('overflow-wrap: anywhere')
  })

  it('is never cut with an ellipsis', () => {
    expect(block).not.toContain('text-overflow')
    expect(block).not.toContain('nowrap')
    expect(block).not.toContain('overflow: hidden')
  })

  it('keeps its normal weight, also on the chosen row', () => {
    expect(block).toContain('font-weight: 400')
  })

  it('CONTROL: the title line still cuts, so the check can tell the two blocks apart', () => {
    expect(blockOf('.optionMain')).toContain('text-overflow: ellipsis')
  })
})
