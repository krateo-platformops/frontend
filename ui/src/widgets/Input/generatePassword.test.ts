import { describe, expect, it, vi } from 'vitest'

import { GENERATED_PASSWORD_LENGTH, PASSWORD_ALPHABET, generatePassword } from './generatePassword'

describe('generatePassword', () => {
  it('is 20 characters of the alphabet, and two are not alike', () => {
    const first = generatePassword()
    const second = generatePassword()
    expect(first).toHaveLength(GENERATED_PASSWORD_LENGTH)
    expect([...first].every((char) => PASSWORD_ALPHABET.includes(char))).toBe(true)
    expect(first).not.toBe(second)
  })

  it('has none of the characters people misread', () => {
    for (const char of ['0', 'O', '1', 'l', 'I']) { expect(PASSWORD_ALPHABET).not.toContain(char) }
  })

  it('CONTROL: bytes that would favour the first characters are thrown away', () => {
    // 256 % 56 = 32: bytes 224-255 are refused, so a stream of them draws nothing until a usable byte arrives.
    const feed = [new Uint8Array(20).fill(255), new Uint8Array(20).fill(5)]
    const out = generatePassword((bytes) => {
      bytes.set(feed.shift()!)
      return bytes
    })
    expect(out).toBe(PASSWORD_ALPHABET[5].repeat(20))
  })
})

describe('generatePassword: where it draws from and where it goes', () => {
  it('draws from crypto.getRandomValues, never Math.random', () => {
    const crypt = vi.spyOn(crypto, 'getRandomValues')
    const math = vi.spyOn(Math, 'random')
    generatePassword()
    expect(crypt).toHaveBeenCalled()
    expect(math).not.toHaveBeenCalled()
    crypt.mockRestore()
    math.mockRestore()
  })

  it('is never logged', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) => vi.spyOn(console, method))
    generatePassword()
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
    }
  })
})
