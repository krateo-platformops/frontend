/**
 * `checkboxes[].sourceLink.textLocales`: the words of a picked text's link, given per language. The page resolves the widget data
 * (resolveMessageKeys) before the Form draws it, and `checkboxLink` is the one function that says what is drawn.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { resolveMessageKeys, setLocale } from '../../i18n'
import type { PickState } from '../../utils/sourcePick'

import { checkboxLink } from './fieldConfig'
import formSchema from './Form.schema.json'

const WORDS = { en: 'Read the privacy notice', it: 'Leggi l’informativa sulla privacy' }
const picked = { entry: { noticeUrl: 'https://svc.example/notice' }, state: 'picked' } as unknown as PickState

afterEach(async () => { await setLocale('en') })

describe('the words of a picked text’s link, per language', () => {
  const drawn = (textLocales: Record<string, string>) => {
    const data = resolveMessageKeys({ checkboxes: [{ fromPick: 'first', name: 'agree', sourceLink: { from: 'noticeUrl', text: 'the literal', textLocales } }] })
    return checkboxLink(data.checkboxes[0], picked)
  }

  it.each(['en', 'it'] as const)('are drawn in the visitor’s, for %s', async (locale) => {
    await setLocale(locale)
    expect(drawn(WORDS)).toEqual({ href: 'https://svc.example/notice', text: WORDS[locale] })
  })

  it('are the English ones for a language the map does not have', async () => {
    await setLocale('it')
    expect(drawn({ en: WORDS.en })?.text).toBe(WORDS.en)
  })

  // The widget's CRD is generated from this schema: a field the schema does not declare is dropped by the API server, or refuses the object.
  it('the schema declares them for both links', () => {
    const checkbox = formSchema.properties.spec.properties.widgetData.properties.checkboxes.items.properties
    expect(checkbox.sourceLink.properties).toHaveProperty('textLocales')
    expect(checkbox.sourceLink.properties.textLocales.type).toBe(checkbox.link.properties.textLocales.type)
    expect(checkbox.sourceLink.properties.textLocales.additionalProperties).toEqual(checkbox.link.properties.textLocales.additionalProperties)
  })
})
