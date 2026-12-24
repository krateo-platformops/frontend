import { describe, expect, it } from 'vitest'

import { chooseNotice, NOTICE_MAX_LENGTH } from './noticeText'

const BOTH = { en: 'English text.', it: 'Testo italiano.' }

describe('chooseNotice: which text of the install’s chat notice a person reads', () => {
  it('reads the person’s own language first', () => {
    expect(chooseNotice(BOTH, 'it', 'en')).toBe('Testo italiano.')
    expect(chooseNotice(BOTH, 'en', 'it')).toBe('English text.')
  })

  it('falls to the platform’s default language when the person’s is missing', () => {
    expect(chooseNotice({ it: 'Testo italiano.' }, 'en', 'it')).toBe('Testo italiano.')
  })

  it('then to English, then to the first language present', () => {
    expect(chooseNotice({ en: 'English text.', it: 'Testo italiano.' }, 'fr', null)).toBe('English text.')
    expect(chooseNotice({ it: 'Testo italiano.' }, 'en', null)).toBe('Testo italiano.')
    expect(chooseNotice({ de: 'Deutscher Text.', fr: 'Texte.' }, 'it', null)).toBe('Deutscher Text.')
  })

  it('counts an empty, blank or non-text value as missing and goes on to the next language', () => {
    expect(chooseNotice({ en: 'English text.', it: '' }, 'it', null)).toBe('English text.')
    expect(chooseNotice({ en: 'English text.', it: '   ' }, 'it', null)).toBe('English text.')
    expect(chooseNotice({ en: 'English text.', it: 7 }, 'it', null)).toBe('English text.')
    expect(chooseNotice({ en: ' ', it: '' }, 'it', 'en')).toBe('')
  })

  it('says nothing when the block is unset or is not an object', () => {
    for (const block of [undefined, null, '', 'text', 7, [], ['en text']]) {
      expect(chooseNotice(block, 'en', null)).toBe('')
    }
    expect(chooseNotice({}, 'en', null)).toBe('')
  })

  it('returns the text trimmed, and as written: markup is not interpreted here', () => {
    expect(chooseNotice({ en: '  <b>Bold</b> & “quotes”  ' }, 'en', null)).toBe('<b>Bold</b> & “quotes”')
  })

  it('cuts a text that got in over the schema’s limit, by characters', () => {
    const long = 'é'.repeat(NOTICE_MAX_LENGTH + 30)
    expect([...chooseNotice({ en: long }, 'en', null)]).toHaveLength(NOTICE_MAX_LENGTH)
    expect(chooseNotice({ en: 'é'.repeat(NOTICE_MAX_LENGTH) }, 'en', null)).toBe('é'.repeat(NOTICE_MAX_LENGTH))
  })
})
