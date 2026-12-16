import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from '../../i18n'

import { locationText } from './sections'

describe('the first section of a form says only what the form has', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    ['en', ['name', 'namespace'], 'Name and location', 'What it is called and where it lives.'],
    ['en', ['name'], 'Name', 'What it is called.'],
    ['it', ['name', 'namespace'], 'Nome e posizione', 'Come si chiama e dove si trova.'],
    ['it', ['name'], 'Nome', 'Come si chiama.'],
  ] as const)('%s, fields %j: %s', async (lang, fields, label, hint) => {
    await setLocale(lang)
    expect(locationText(fields)).toEqual({ hint, label })
  })
})
