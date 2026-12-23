import { describe, expect, it } from 'vitest'

import { omitEmptySecretPaths } from './secretFields'

/**
 * A person typed into a password field of an edit form and cleared it again. Sending `""` would overwrite the stored secret with nothing, so an
 * empty secret is taken out of what is sent; anything with a character in it is a value and is sent.
 */
describe('omitEmptySecretPaths', () => {
  const top = [['password']]

  it('typed and then cleared, at the top level: the key is gone', () => {
    expect(omitEmptySecretPaths({ name: 'db', password: '' }, top)).toEqual({ name: 'db' })
    expect('password' in omitEmptySecretPaths({ name: 'db', password: '' }, top)).toBe(false)
  })

  it('a secret with something in it is kept, a lone space included', () => {
    expect(omitEmptySecretPaths({ password: 'x' }, top)).toEqual({ password: 'x' })
    expect(omitEmptySecretPaths({ password: ' ' }, top)).toEqual({ password: ' ' })
  })

  it('a normal field emptied on purpose is still sent as the empty string', () => {
    expect(omitEmptySecretPaths({ description: '', password: '' }, top)).toEqual({ description: '' })
  })

  it('nested: the secret goes, and a parent that held nothing else goes with it, up the chain', () => {
    const paths = [['spec', 'auth', 'token']]
    expect(omitEmptySecretPaths({ name: 'a', spec: { auth: { token: '' } } }, paths)).toEqual({ name: 'a' })
    // a parent that holds something else stays
    expect(omitEmptySecretPaths({ spec: { auth: { token: '', user: 'u' } } }, paths)).toEqual({ spec: { auth: { user: 'u' } } })
  })

  it('an object that was empty before the removal stays', () => {
    expect(omitEmptySecretPaths({ labels: {}, password: '' }, top)).toEqual({ labels: {} })
  })

  it('a secret inside a list entry: removed from that entry only, the entry and the list stay', () => {
    const paths = [['users', '*', 'password']]
    expect(omitEmptySecretPaths({ users: [{ name: 'a', password: '' }, { name: 'b', password: 'pw' }, { password: '' }] }, paths))
      .toEqual({ users: [{ name: 'a' }, { name: 'b', password: 'pw' }, {}] })
  })

  it('a list of secrets: an empty one is dropped, the others stay', () => {
    expect(omitEmptySecretPaths({ tokens: ['a', '', 'b'] }, [['tokens', '*']])).toEqual({ tokens: ['a', 'b'] })
  })

  it('nothing to remove: the same object comes back', () => {
    const values = { name: 'n', password: 'x' }
    expect(omitEmptySecretPaths(values, top)).toBe(values)
    const untouched = { name: 'n' }
    expect(omitEmptySecretPaths(untouched, top)).toBe(untouched)
  })

  it('a field that is not a secret is never touched, whatever its path looks like', () => {
    expect(omitEmptySecretPaths({ other: '' }, top)).toEqual({ other: '' })
  })
})
