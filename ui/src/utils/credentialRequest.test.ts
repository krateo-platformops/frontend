// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { credentialRequestOf } from './credentialRequest'

const graphics = { backgroundColor: '', displayName: '', icon: '', textColor: '' }
const BASIC = { graphics, kind: 'basic', name: 'basic', path: '/basic/login' }
const LDAP = { graphics, kind: 'ldap', name: 'corp', path: '/ldap/login' }
const request = (method: typeof BASIC, username: string, password: string) => {
  const built = credentialRequestOf(method, 'http://authn.test/x', { password, username })
  if (!built.ok) { throw new Error(built.reason) }
  return built.request
}
const bytesOf = (header: string) => Buffer.from(header.replace('Basic ', ''), 'base64')
const PASSWORDS = ['', 'plain', 'caffè', '10€', 'łódź', 'Über ä ö', 'a"b\'c', 'a:b:c', 'back\\slash', '  spaces around  ', 'e\u0301', '\u00e9']

describe('the basic request', () => {
  it('keeps the header of a plain ASCII pair byte for byte', () => {
    expect(request(BASIC, 'ada', 'pw-1:2 "x"').init.headers.Authorization).toBe(`Basic ${btoa('ada:pw-1:2 "x"')}`)
  })

  it.each(PASSWORDS)('sends the UTF-8 bytes of what was typed: %j', (password) => {
    const { init } = request(BASIC, 'zoë', password)
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    expect(bytesOf(init.headers.Authorization).equals(Buffer.from(`zoë:${password}`, 'utf8'))).toBe(true)
  })

  it('refuses a username with a colon, which would be read as another username', () => {
    expect(credentialRequestOf(BASIC, 'http://authn.test/x', { password: 'p', username: 'a:b' })).toEqual({ ok: false, reason: 'ColonInUsername' })
  })
})

describe('the ldap request', () => {
  it.each(PASSWORDS)('is a POST with the pair as JSON, as typed, and no header that holds it: %j', (password) => {
    const { init, url } = request(LDAP, 'a:b@ex.test', password)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body ?? '')).toEqual({ password, username: 'a:b@ex.test' })
    expect(url).toBe('http://authn.test/x')
  })
})
