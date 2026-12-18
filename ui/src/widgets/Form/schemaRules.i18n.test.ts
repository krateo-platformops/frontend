import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from '../../i18n'

import { itemCountRules, requiredMessageFor, scalarChecks } from './schemaRules'

afterEach(async () => { await setLocale('en') })

const messages = (label: string, node: object) => scalarChecks(label, node).map((check) => check.message)

describe('the messages a schema implies, in the viewer\'s language', () => {
  it('English is what it always was', () => {
    expect(requiredMessageFor('name', { title: 'Name' })).toBe('Name is required')
    expect(messages('Port', { maximum: 10, minimum: 1, type: 'integer' })).toEqual(['Port must be at least 1', 'Port must be at most 10', 'Port must be a whole number'])
    expect(messages('Slug', { maxLength: 8, minLength: 2, pattern: '^a', type: 'string' })).toEqual(['Use the format this field expects.', 'Slug must be at least 2 characters', 'Slug must be at most 8 characters'])
  })

  it('Italian says the same things in Italian', async () => {
    await setLocale('it')
    expect(requiredMessageFor('name', { title: 'Nome' })).toBe('Nome: campo obbligatorio')
    expect(messages('Porta', { maximum: 10, minimum: 1, type: 'integer' })).toEqual(['Porta deve essere almeno 1', 'Porta deve essere al massimo 10', 'Porta deve essere un numero intero'])
    expect(messages('Slug', { maxLength: 8, minLength: 2, type: 'string' })).toEqual(['Slug deve avere almeno 2 caratteri', 'Slug deve avere al massimo 8 caratteri'])
  })

  it('item counts are said with the right plural in each language', async () => {
    const [min] = itemCountRules('Tags', { minItems: 2 })
    await expect(min.validator(undefined, ['a'])).rejects.toThrow('Tags needs at least 2 entries')
    await setLocale('it')
    await expect(min.validator(undefined, ['a'])).rejects.toThrow('Tags richiede almeno 2 voci')
    const [one] = itemCountRules('Tags', { minItems: 1 })
    await expect(one.validator(undefined, [])).resolves.toBeUndefined()
  })
})
