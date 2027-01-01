import { describe, expect, it } from 'vitest'

import { stalePartName } from './stalePartName'

describe('stalePartName', () => {
  it('is the part’s own title or label', () => {
    expect(stalePartName('Button', { label: 'Sync now' })).toBe('“Sync now”')
    expect(stalePartName('Alert', { label: 'x', title: ' Update available ' })).toBe('“Update available”')
  })

  it('is what it is when it has none, or one with a token that is not written out', () => {
    expect(stalePartName('Table', {})).toBe('the table')
    expect(stalePartName('Alert', { title: 'Paused since {moment:2026-12-25T06:40:00Z}' })).toBe('the notice')
    expect(stalePartName('Segmented', undefined)).toBe('another part')
  })
})
