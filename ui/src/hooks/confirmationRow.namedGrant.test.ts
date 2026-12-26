import { afterEach, describe, expect, it } from 'vitest'

import { resolveMessage, resolveMessageKeys, setLocale } from '../i18n'
import type { RestActionConfirmation } from '../types/Widget'

import { fillConfirmationRow } from './confirmationRow'

/**
 * The access reviews' Approve and Revoke confirmations name the person, the role, where it applies and the binding. The
 * texts are a catalog message each, with the row's values as `${field}` parameters: the widget's keys are resolved when the
 * page is drawn (the parameters still hold the placeholders, which the message carries through), and the click fills them
 * from the row. Both steps together, in both languages and for both `where` branches.
 */
const ref = (name: string) => ['$', '{', name, '}'].join('')
const PREFIX = 'app.access-reviews.grants-table'
const say = async (lang: 'en' | 'it', key: string, params: Record<string, string>) => {
  await setLocale(lang)
  return resolveMessage(key, { params, source: 'app' })
}

const ROW = { binding: 'readers-binding', namespace: 'shop', role: 'view', subject: 'Ada', where: 'namespace' }
const WHOLE = { ...ROW, binding: 'platform-readers', namespace: '', where: 'cluster' }

const confirmationOf = (kind: 'approve' | 'revoke'): RestActionConfirmation => ({
  message: 'literal message',
  messageKey: `${PREFIX}.${kind}-confirm.message-named`,
  messageParams: { binding: ref('binding'), namespace: ref('namespace'), role: ref('role'), subject: ref('subject'), where: ref('where') },
  okLabel: 'ok',
  title: 'literal title',
  titleKey: `${PREFIX}.${kind}-confirm.title-named`,
  titleParams: { subject: ref('subject') },
})

describe('the named access-review confirmations', () => {
  afterEach(async () => { await setLocale('en') })

  it.each([
    ['en', 'approve', ROW, 'Approve Ada’s access?', 'Approving records that Ada still needs the role view in the namespace shop (granted by readers-binding).'],
    ['en', 'approve', WHOLE, 'Approve Ada’s access?', 'Approving records that Ada still needs the role view on the whole platform (granted by platform-readers).'],
    ['it', 'approve', ROW, 'Approvare l’accesso di Ada?', 'Con l’approvazione si registra che Ada ha ancora bisogno del ruolo view nel namespace shop (assegnato da readers-binding).'],
    ['it', 'approve', WHOLE, 'Approvare l’accesso di Ada?', 'Con l’approvazione si registra che Ada ha ancora bisogno del ruolo view su tutta la piattaforma (assegnato da platform-readers).'],
    ['en', 'revoke', ROW, 'Revoke Ada’s access?', 'Ada loses the role view in the namespace shop. Krateo removes them from the role binding readers-binding'],
    ['en', 'revoke', WHOLE, 'Revoke Ada’s access?', 'Ada loses the role view on the whole platform. Krateo removes them from the role binding platform-readers'],
    ['it', 'revoke', ROW, 'Revocare l’accesso di Ada?', 'Ada perde il ruolo view nel namespace shop. Krateo rimuove questo soggetto dal role binding readers-binding'],
    ['it', 'revoke', WHOLE, 'Revocare l’accesso di Ada?', 'Ada perde il ruolo view su tutta la piattaforma. Krateo rimuove questo soggetto dal role binding platform-readers'],
  ] as const)('%s %s %#: the row’s own name and values reach the title and the message', async (lang, kind, row, title, start) => {
    await setLocale(lang)
    const resolved = resolveMessageKeys({ confirmation: confirmationOf(kind) }).confirmation
    const filled = fillConfirmationRow(resolved, row)

    expect(filled?.title).toBe(title)
    expect(filled?.message?.startsWith(start)).toBe(true)
    expect(filled?.title).not.toContain('$')
    expect(filled?.message).not.toContain('$')
  })

  it.each([
    ['en', 'cluster', 'on the whole platform'],
    ['en', 'namespace', 'in the namespace shop'],
    ['it', 'cluster', 'su tutta la piattaforma'],
    ['it', 'namespace', 'nel namespace shop'],
  ] as const)('%s: where=%s says %s, in both messages', async (lang, where, phrase) => {
    const params = { binding: 'b', namespace: 'shop', role: 'view', subject: 'Ada', where }
    expect(await say(lang, `${PREFIX}.approve-confirm.message-named`, params)).toContain(phrase)
    expect(await say(lang, `${PREFIX}.revoke-confirm.message-named`, params)).toContain(phrase)
  })
})
