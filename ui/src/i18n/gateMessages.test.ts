import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * The long messages of the critical actions table. The verbs are one select each (1 = first present, 2 = present after another and
 * so carries the comma, 0 = absent) and the warning body is four counted parts: the first verb has no comma, the following ones have
 * one, there is no double space, and no part leaves a space at either end of the sentence. Every message goes through the frontend's
 * own `resolveMessage`, the way a widget resolves it.
 */
const VERBS = ['create', 'update', 'patch', 'delete', 'deletecollection', 'connect', 'get', 'list', 'watch'] as const
const WORDS = {
  en: { connect: 'connect', create: 'create', delete: 'delete', deletecollection: 'delete in bulk', get: 'read', list: 'list', patch: 'change', update: 'update', watch: 'watch' },
  it: { connect: 'connettersi', create: 'creare', delete: 'eliminare', deletecollection: 'eliminare in blocco', get: 'leggere', list: 'elencare', patch: 'modificare', update: 'aggiornare', watch: 'osservare' },
} as const

const SAID = {
  en: {
    removed: (count: number) => (count === 1 ? '1 action was removed.' : `${count} actions were removed.`),
    unknown: () => 'Whether the levels are set up on this platform could not be read.',
    unset: (count: number) => (count === 1 ? '1 action asks for a level that is not set up on this platform.' : `${count} actions ask for levels that are not set up on this platform.`),
    weaker: (count: number) => (count === 1 ? '1 action protects less than the approved version.' : `${count} actions protect less than the approved version.`),
  },
  it: {
    removed: (count: number) => (count === 1 ? '1 azione è stata rimossa.' : `${count} azioni sono state rimosse.`),
    unknown: () => 'Non è stato possibile leggere se i livelli sono configurati su questa piattaforma.',
    unset: (count: number) => (count === 1 ? '1 azione richiede un livello non configurato su questa piattaforma.' : `${count} azioni richiedono livelli non configurati su questa piattaforma.`),
    weaker: (count: number) => (count === 1 ? '1 azione protegge meno della versione approvata.' : `${count} azioni proteggono meno della versione approvata.`),
  },
}

const subsets = Array.from({ length: 2 ** VERBS.length - 1 }, (_, index) => VERBS.filter((_verb, bit) => Math.floor((index + 1) / 2 ** bit) % 2 === 1))
const flags = (present: readonly string[]): MessageParams => {
  let seen = false

  return Object.fromEntries(VERBS.map((verb) => {
    if (!present.includes(verb)) {
      return [verb, 0]
    }
    const value = seen ? 2 : 1
    seen = true

    return [verb, value]
  }))
}

describe.each(['en', 'it'] as const)('the critical actions table messages in %s', (lang) => {
  afterEach(async () => { await setLocale('en') })

  it('lists the verbs of every combination: the first without a comma, the following ones with one', async () => {
    await setLocale(lang)
    const wrong = subsets.flatMap((present) => {
      const list = present.map((verb) => WORDS[lang][verb]).join(', ')
      const ops = resolveMessage('app.blueprint-onboarding.approve.gate-ops', { params: { ...flags(present), resource: 'pods' }, source: 'app' })
      const open = resolveMessage('app.blueprint-onboarding.approve.gate-open', { params: flags(present), source: 'app' })
      const wantOpen = `${lang === 'en' ? 'Not protected' : 'Non protetto'}: ${list}`
      const except = resolveMessage('app.blueprint-onboarding.approve.gate-open-except', { params: flags(present), source: 'app' })
      const wantExcept = `${lang === 'en' ? 'Not protected: everything except' : 'Non protetto: tutto tranne'} ${list}`

      return [ops === `${list} pods` ? '' : `ops ${present.join(',')}: ${ops}`, open === wantOpen ? '' : `open ${present.join(',')}: ${open}`, except === wantExcept ? '' : `except ${present.join(',')}: ${except}`].filter(Boolean)
    })
    expect(wrong).toEqual([])
  })

  it('says the four warning parts in order, one space between two parts, none at either end, for every combination', async () => {
    await setLocale(lang)
    const said = SAID[lang]
    const combinations = [0, 1, 3].flatMap((weaker) => [0, 1, 2].flatMap((removed) => [0, 1].flatMap((unknown) => [0, 1, 4].map((unset) => ({ removed, unknown, unset, weaker })))))
    const wrong = combinations.flatMap((counts) => {
      const body = resolveMessage('app.blueprint-onboarding.approve.gate-warn-body', { params: counts, source: 'app' })
      const want = [counts.weaker && said.weaker(counts.weaker), counts.removed && said.removed(counts.removed), counts.unknown && said.unknown(), counts.unset && said.unset(counts.unset)].filter(Boolean).join(' ')

      return body === want ? [] : [`${counts.weaker}/${counts.removed}/${counts.unknown}/${counts.unset}: "${body}"`]
    })
    expect(wrong).toEqual([])
  })
})
