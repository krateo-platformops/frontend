import { describe, expect, it } from 'vitest'

import { initialsOf } from './initialsOf'

describe('initialsOf', () => {
  it('is the first letter of the first two words, upper-cased', () => {
    expect(initialsOf('Ada Admin')).toBe('AA')
    expect(initialsOf('ada king lovelace')).toBe('AK')
    expect(initialsOf('tess')).toBe('T')
  })

  it('is empty for no name', () => {
    expect(initialsOf('')).toBe('')
    expect(initialsOf('   ')).toBe('')
  })
})
