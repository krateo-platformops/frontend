import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { i18n } from '../../i18n'
import { loadCatalog } from '../../i18n/i18n'

import { firstSentence, patternSentence } from './patternSentence'
import { scalarChecks } from './schemaRules'

// The Italian catalog is a file of its own, fetched when the language is wanted; a test that switches by hand asks for it first.
beforeAll(async () => { await loadCatalog('it') })
afterEach(async () => { await i18n.changeLanguage('en') })

const sentenceOf = (pattern: string, description?: string) => patternSentence(new RegExp(pattern, 'u'), description === undefined ? {} : { description })

describe('the sentence a value that does not match a pattern is told', () => {
  it.each([
    ['a Kubernetes name, however its class is spelled', '^[a-z0-9]([-a-z0-9]*[a-z0-9])?$', 'Use lowercase letters, digits and dashes, starting and ending with a letter or digit, like my-app.'],
    ['the same name, the class spelled the other way', '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$', 'Use lowercase letters, digits and dashes, starting and ending with a letter or digit, like my-app.'],
    ['a name that may hold dots', '^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$', 'Use lowercase letters, digits, dashes and dots, each part starting and ending with a letter or digit, like my-app.example.com.'],
    ['lowercase words with dashes', '^[a-z0-9-]+$', 'Use lowercase letters, digits and dashes, like my-app.'],
    ['a name that must start with a letter', '^[a-z]([-a-z0-9]*[a-z0-9])?$', 'Use lowercase letters, digits and dashes, starting with a letter and ending with a letter or digit, like my-app.'],
    ['digits', '^[0-9]+$', 'Use digits only, like 8080.'],
  ])('says what to type for %s, with an example', (_name, pattern, sentence) => {
    expect(sentenceOf(pattern)).toBe(sentence)
  })

  it('says it in Italian, with the example', async () => {
    await i18n.changeLanguage('it')
    expect(sentenceOf('^[0-9]+$')).toBe('Usa solo cifre, ad esempio 8080.')
    expect(sentenceOf('^[a-z0-9-]+$')).toBe('Usa lettere minuscole, cifre e trattini, ad esempio my-app.')
    expect(sentenceOf('^[a-z]([-a-z0-9]*[a-z0-9])?$')).toBe('Usa lettere minuscole, cifre e trattini, iniziando con una lettera e terminando con una lettera o una cifra, ad esempio my-app.')
    expect(sentenceOf('^[a-z]+$')).toBe('Controlla il formato di questo valore.')
  })

  it('says only to check the format for a shape it does not know', () => {
    expect(sentenceOf('^[a-z]+$')).toBe('Check the format of this value.')
  })

  it('adds the first sentence of the field\u2019s own description, and no more', () => {
    expect(sentenceOf('^[a-z]+$', 'Three letters, like abc. Anything else is refused. See the guide.')).toBe('Check the format of this value. Three letters, like abc.')
    expect(sentenceOf('^[a-z]+$', '  ')).toBe('Check the format of this value.')
  })

  it('NEVER shows the pattern: not for a known shape, not for an unknown one, not with a description', () => {
    const pattern = '^[A-Z]{3}-[0-9]+$'
    for (const sentence of [sentenceOf(pattern), sentenceOf(pattern, 'A code.'), sentenceOf('^[0-9]+$')]) {
      expect(sentence).not.toContain('^')
      expect(sentence).not.toContain('$')
      expect(sentence).not.toContain('[')
    }
  })

  it('is what a scalar field of the schema says when its pattern is broken', () => {
    const [check] = scalarChecks('Code', { description: 'Three capitals and a number. Free text.', pattern: '^[A-Z]{3}-[0-9]+$', type: 'string' })
    expect(check.message).toBe('Check the format of this value. Three capitals and a number.')
    expect(check.ok('ABC-12')).toBe(true)
    expect(check.ok('abc')).toBe(false)
  })

  it('keeps the author\u2019s own message over any of these', () => {
    const [check] = scalarChecks('Code', { __krateoPatternMessage: 'Write it like ABC-12.', pattern: '^[A-Z]{3}-[0-9]+$', type: 'string' } as object)
    expect(check.message).toBe('Write it like ABC-12.')
  })
})

describe('firstSentence', () => {
  it('cuts at the first full stop, question or exclamation mark followed by a space', () => {
    expect(firstSentence('One. Two.')).toBe('One.')
    expect(firstSentence('Why? Because.')).toBe('Why?')
    expect(firstSentence('Version 1.2 works')).toBe('Version 1.2 works')
    expect(firstSentence(undefined)).toBe('')
  })
})
