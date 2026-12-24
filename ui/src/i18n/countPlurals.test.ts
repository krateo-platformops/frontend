import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * The sentences that count criteria, errors, inputs and tools: the noun follows the number in both languages ("1 criterio su 3
 * soddisfatto", "1 errore"), and a count that arrives as a text reads the same as a number. Every sentence goes through the frontend's
 * own `resolveMessage`, the way a widget resolves it.
 */
type Sentence = {
  key: string
  params: (count: number | string) => MessageParams
  en: (count: number) => string
  it: (count: number) => string
}

const criteria = (key: string, en: string, it_: string): Sentence => ({
  en: (count) => `${en}${count} of 3 criteria met`,
  it: (count) => `${it_}${count} ${count === 1 ? 'criterio su 3 soddisfatto' : 'criteri su 3 soddisfatti'}`,
  key,
  params: (count) => ({ met: count, total: 3 }),
})

const SENTENCES: Sentence[] = [
  {
    en: (count) => `${count} of 3 criteria met.`,
    it: (count) => `${count} ${count === 1 ? 'criterio su 3 soddisfatto' : 'criteri su 3 soddisfatti'}.`,
    key: 'app.blueprints.detail.evidence-level-count',
    params: (count) => ({ met: count }),
  },
  criteria('app.blueprints.detail.evidence-head-krateo', 'Krateo certified · ', 'Certificato Krateo · '),
  criteria('app.blueprints.detail.evidence-head-approved', 'Approved here · ', 'Approvato qui · '),
  criteria('app.blueprints.detail.evidence-head-approved-not', 'Not approved here yet · ', 'Non ancora approvato qui · '),
  criteria('app.blueprint-onboarding.start.verdict', 'Not approved here yet · ', 'Non ancora approvato qui · '),
  {
    en: (count) => `Not valid: ${count} ${count === 1 ? 'error' : 'errors'}`,
    it: (count) => `Non valido: ${count} ${count === 1 ? 'errore' : 'errori'}`,
    key: 'app.blueprint-onboarding.validate.alert-invalid-title',
    params: (count) => ({ n: count }),
  },
  {
    en: (count) => `Rendered with placeholders for ${count} ${count === 1 ? 'required input' : 'required inputs'}: a.b`,
    it: (count) => `Generato con segnaposto per ${count} ${count === 1 ? 'input obbligatorio' : 'input obbligatori'}: a.b`,
    key: 'app.blueprint-onboarding.validate.value-placeholders',
    params: (count) => ({ n: count, paths: 'a.b' }),
  },
  {
    en: (count) => `ada holds ${count} ${count === 1 ? 'grant' : 'grants'}. They are not removed: open Manage access and revoke them, or they apply again if the account is re-created.`,
    it: (count) => `ada ha ${count} ${count === 1 ? 'concessione' : 'concessioni'}. Non vengono rimosse: apri Gestisci accesso e revocale, altrimenti si applicano di nuovo se l’account viene ricreato.`,
    key: 'app.settings.users.delete-confirm-grants',
    params: (count) => ({ grants: count, user: 'ada' }),
  },
  {
    en: (count) => `run ${count} ${count === 1 ? 'write tool' : 'write tools'}`,
    it: (count) => `eseguire ${count} ${count === 1 ? 'strumento di scrittura' : 'strumenti di scrittura'}`,
    key: 'app.agentiko.run-timeline.approval.run-tools',
    params: (count) => ({ count }),
  },
]

const COUNTS = [0, 1, 2, 3] as const
const say = async (lang: 'en' | 'it', key: string, params: MessageParams) => {
  await setLocale(lang)

  return resolveMessage(key, { params, source: 'app' })
}

describe.each(SENTENCES)('$key', (sentence) => {
  afterEach(async () => { await setLocale('en') })

  it.each(COUNTS)('count %s, as a number', async (count) => {
    expect(await say('en', sentence.key, sentence.params(count))).toBe(sentence.en(count))
    expect(await say('it', sentence.key, sentence.params(count))).toBe(sentence.it(count))
  })

  it.each(COUNTS)('count %s, as a text', async (count) => {
    expect(await say('en', sentence.key, sentence.params(String(count)))).toBe(sentence.en(count))
    expect(await say('it', sentence.key, sentence.params(String(count)))).toBe(sentence.it(count))
  })
})
