// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { highlightText } from './highlight'

afterEach(cleanup)
const marks = (text: string, term: string) => {
  const { container } = render(<p>{highlightText(text, term)}</p>)
  return { marks: [...container.querySelectorAll('mark')].map((mark) => mark.textContent), text: container.textContent }
}

describe('highlightText', () => {
  it('wraps each case-insensitive match and keeps the text as it was', () => {
    expect(marks('Backup window for backups', 'BACKUP')).toEqual({ marks: ['Backup', 'backup'], text: 'Backup window for backups' })
  })

  it('returns the text untouched for a blank term or no match', () => {
    expect(marks('Backup window', '  ').marks).toEqual([])
    expect(marks('Backup window', 'zzz').marks).toEqual([])
  })

  it('treats the term as plain text, not a pattern', () => {
    expect(marks('a.b and axb', 'a.b').marks).toEqual(['a.b'])
  })
})
