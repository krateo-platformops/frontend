import { beforeAll, describe, expect, it } from 'vitest'

import en from './en.json'
import { loadCatalog } from './i18n'
import it_ from './it.json'
import { resolveMessage } from './resolve'

beforeAll(async () => { await loadCatalog('it') })

const say = (key: string, locale: 'en' | 'it', params: Record<string, string | number> = {}) => resolveMessage(`app.audit.${key}`, { locale, params })

describe('an exported audit file and the line above it', () => {
  it('says how many records match and how many the file holds when it is cut', () => {
    const params = { count: 12345, limit: 10000 }
    expect(say('actors.file-people-cut', 'en', params)).toBe('12,345 records of people. The file holds only the latest 10,000.')
    expect(say('actors.file-platform-cut', 'it', params)).toBe('12.345 record dei servizi della piattaforma. Il file contiene solo gli ultimi 10.000.')
    expect(say('actors.file-all-cut', 'it', params)).toBe('12.345 record delle persone e dei servizi della piattaforma. Il file contiene solo gli ultimi 10.000.')
  })

  // The cells of the file are the same for every reader; the headings say what they are in.
  it('names UTC and English in the headings of the file', () => {
    const keys = ['time', 'action-english', 'outcome-english', 'trace-english'].map((name) => `table.column-${name}`)
    expect(keys.map((key) => say(key, 'en'))).toEqual(['Time (UTC)', 'Action (English)', 'Outcome (English)', 'Trace (English)'])
    expect(keys.map((key) => say(key, 'it'))).toEqual(['Ora (UTC)', 'Azione (in inglese)', 'Esito (in inglese)', 'Traccia (in inglese)'])
  })

  // The file states what was read, and when; it never calls itself complete or a proof.
  it('never promises completeness', () => {
    const texts = [en, it_].flatMap((catalog) => Object.entries(catalog as Record<string, string>).filter(([key]) => /^app\.audit\.(table\.column-file|actors\.file|export\.)/.test(key)))
    expect(texts.length).toBeGreaterThan(30)
    expect(texts.filter(([, text]) => /\b(complete|evidence|audit-proof|complet[oi]|prova|a prova di)\b/i.test(text))).toEqual([])
  })
})
