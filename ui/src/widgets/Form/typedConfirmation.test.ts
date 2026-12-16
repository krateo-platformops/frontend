import { describe, expect, it } from 'vitest'

import { confirmationFor } from './typedConfirmation'

const confirmation = { prompt: 'Type it', text: 'administrator', when: { equals: 'admin', field: 'group' } }

describe('confirmationFor', () => {
  it('is the confirmation while the field holds the value, compared as text', () => {
    expect(confirmationFor(confirmation, { group: 'admin' })).toBe(confirmation)
    expect(confirmationFor({ ...confirmation, when: { equals: '3', field: 'n' } }, { n: 3 })).toBeDefined()
  })

  it('is nothing while it holds another value, or none', () => {
    expect(confirmationFor(confirmation, { group: 'portal' })).toBeUndefined()
    expect(confirmationFor(confirmation, {})).toBeUndefined()
    expect(confirmationFor(confirmation, undefined)).toBeUndefined()
    expect(confirmationFor(confirmation, { group: ['admin'] })).toBeUndefined()
  })

  it('CONTROL: with no `when` it is the confirmation whatever the values', () => {
    const plain = { text: 'x' }
    expect(confirmationFor(plain, {})).toBe(plain)
    expect(confirmationFor(undefined, { group: 'admin' })).toBeUndefined()
  })
})
