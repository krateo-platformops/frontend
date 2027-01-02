// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import CodeHighlighter, { HIGHLIGHTED_LANGUAGES } from './CodeHighlighter'

const sources = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx'], { eager: true, import: 'default', query: '?raw' })

describe('CodeHighlighter', () => {
  it('registers exactly the languages the code shows', () => {
    const shown = new Set<string>()
    for (const [file, text] of Object.entries(sources)) {
      if (file.includes('/CodeHighlighter/')) { continue }
      for (const match of text.matchAll(/<SyntaxHighlighter[^>]*?language=['"{]+([a-z]+)/gs)) { shown.add(match[1]) }
    }
    expect([...shown].sort()).toEqual([...HIGHLIGHTED_LANGUAGES].sort())
  })

  it('colours YAML and JSON', () => {
    const yaml = render(<CodeHighlighter label='code' language='yaml'>{'a: 1\nb: true'}</CodeHighlighter>)
    expect(yaml.container.querySelector('[class*="hljs-"], [style]')).not.toBeNull()
    const json = render(<CodeHighlighter label='code' language='json'>{'{"a": 1}'}</CodeHighlighter>)
    expect(json.container.textContent).toContain('"a"')
  })

  it('draws an unknown language as plain text, with no guessed colours', () => {
    const view = render(<CodeHighlighter label='code' language='cobol'>{'MOVE 1 TO X'}</CodeHighlighter>)
    expect(view.container.textContent).toBe('MOVE 1 TO X')
    expect(view.container.querySelectorAll('[class^="hljs-"]')).toHaveLength(0)
  })
})
