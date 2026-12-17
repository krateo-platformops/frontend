/**
 * A Markdown's box ends where its last element's content ends: the reset's bottom margin on a last
 * paragraph (1em on `p`) sat inside the box and left a band under the text, in the card or column
 * the Markdown closes (the public page's "Already have an account?" line at 390px was 12px taller
 * than its text). The space to what follows is the container's gap.
 *
 * jsdom applies no stylesheet, so this reads the module's CSS: the nested `> *:last-child` rule
 * sits in `.markdown`, next to the first-child rule that trims the top.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, 'Markdown.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('a Markdown has no trailing margin inside its box', () => {
  it('trims the last element\'s bottom margin, as the first element\'s top margin is trimmed', () => {
    expect(css).toMatch(/>\s*\*:first-child\s*\{\s*margin-top:\s*0;\s*\}/)
    expect(css).toMatch(/>\s*\*:last-child\s*\{\s*margin-bottom:\s*0;\s*\}/)
  })

  it('does it inside `.markdown`, not for every last child on the page', () => {
    const markdownBlock = css.slice(css.indexOf('.markdown {'), css.indexOf('.markdown.secondary'))
    expect(markdownBlock).toMatch(/>\s*\*:last-child\s*\{\s*margin-bottom:\s*0;\s*\}/)
  })

  it('does the same for a code block that closes it, whose margin is a rule and not an inline style', () => {
    expect(css).toMatch(/\.codeBlock\s*>\s*pre\s*\{\s*margin:\s*var\(--spacing-sm\)\s*0;\s*\}/)
    expect(css).toMatch(/\.markdown\s*>\s*\.codeBlock:last-child\s*>\s*pre\s*\{\s*margin-bottom:\s*0;\s*\}/)
    const tsx = readFileSync(join(__dirname, 'Markdown.tsx'), 'utf8')
    expect(tsx).not.toMatch(/margin:\s*'var\(--spacing-sm\) 0'/)
  })
})
