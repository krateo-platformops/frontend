import { describe, expect, it } from 'vitest'

import { MAX_NAME, parseSavedBrand, savedName } from './brandJson'

/** The installation's own name in brand.json (`login.name`): plain text, cut at 40, absent when blank. */
const withName = (name: unknown) => JSON.stringify({ login: { name } })

describe('the own name in brand.json', () => {
  it('is kept, trimmed', () => {
    expect(parseSavedBrand(withName('  Acme Cloud  '))).toEqual({ name: 'Acme Cloud' })
  })

  it('is cut at 40 characters, never refused', () => {
    const long = 'A'.repeat(55)
    expect(savedName(long)).toBe('A'.repeat(MAX_NAME))
    expect(parseSavedBrand(withName(long))).toEqual({ name: 'A'.repeat(MAX_NAME) })
  })

  it.each([[''], ['   '], [42], [null], [{ text: 'x' }], [['x']]])('%j counts as no name', (value) => {
    expect(parseSavedBrand(withName(value))).toBeUndefined()
  })

  it('drops control characters and keeps markup as plain text', () => {
    expect(savedName('Ac\u0000me\u0007 <b>Cloud</b>')).toBe('Acme <b>Cloud</b>')
  })

  it('comes with the other keys of the saved brand', () => {
    const text = JSON.stringify({ login: { logoAlt: 'Acme', logoUrl: 'https://cdn.example.com/l.svg', name: 'Acme Cloud' } })
    expect(parseSavedBrand(text)).toEqual({ logoAlt: 'Acme', logoUrl: 'https://cdn.example.com/l.svg', name: 'Acme Cloud' })
  })
})
