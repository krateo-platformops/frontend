/**
 * A link in a Markdown is underlined, whatever its tone: colour alone does not mark it as a link
 * inside a sentence (WCAG 1.4.1, axe link-in-text-block). It was underlined only under
 * `tone: secondary`, so the public pages' privacy-policy and "Sign in" links failed.
 *
 * jsdom applies no stylesheet, so this reads the module's rule.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(join(__dirname, '..', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (css: string, selector: string): string => css.match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.]/g, '\\.')}\\s*\\{([^{}]*)\\}`))?.[1] ?? ''

describe('links in running text are underlined', () => {
  it('a Markdown link, in every tone', () => {
    expect(rule(read('Markdown/Markdown.module.css'), '.markdown a')).toMatch(/text-decoration:\s*underline;/)
  })

  it('a Paragraph link (Linkify)', () => {
    expect(rule(read('Paragraph/Paragraph.module.css'), '.paragraph a')).toMatch(/text-decoration:\s*underline;/)
  })

  it('the link inside a Form checkbox\'s label', () => {
    expect(rule(read('Form/Form.module.css'), '.checkbox a')).toMatch(/text-decoration:\s*underline;/)
  })
})
