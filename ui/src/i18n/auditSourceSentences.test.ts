import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/** The audit page's counted sentences: the noun follows the number, and a large number is grouped in both languages, wherever it stands in the sentence. */
const SENTENCES: [key: string, params: MessageParams, en: string, it: string][] = [
  ['app.audit.left-out.one', { count: 1 }, '1 record from 1 source isn’t shown on this page.', '1 record di 1 fonte non è mostrato in questa pagina.'],
  ['app.audit.left-out.one', { count: 3412 }, '3,412 records from 1 source aren’t shown on this page.', '3.412 record di 1 fonte non sono mostrati in questa pagina.'],
  ['app.audit.left-out.many', { count: 3412, sources: 2 }, '3,412 records from 2 sources aren’t shown on this page.', '3.412 record di 2 fonti non sono mostrati in questa pagina.'],
  ['app.audit.table.outcome-kept', { suffix: '' }, 'Kept on purpose', 'Conservato di proposito'],
  ['app.audit.actors.line-platform', { count: 37, failed: 1 }, '37 records of the platform’s own services in this period, 1 failed.', '37 record dei servizi della piattaforma in questo periodo, 1 non riuscito.'],
  ['app.audit.actors.line-platform', { count: 1, failed: 0 }, '1 record of the platform’s own services in this period.', '1 record dei servizi della piattaforma in questo periodo.'],
  ['app.audit.actors.line-people', { count: 3412, failed: 1004 }, '3,412 records of people in this period, 1,004 failed or denied.', '3.412 record delle persone in questo periodo, 1.004 non riusciti o negati.'],
  ['app.audit.actors.file-people', { count: 42 }, '42 records of people. The file holds only these.', '42 record delle persone. Il file contiene solo questi.'],
  ['app.audit.actors.file-platform', { count: 1 }, '1 record of the platform’s own services. The file holds only this one.', '1 record dei servizi della piattaforma. Il file contiene solo questo.'],
  ['app.audit.user.service-account', { name: 'example' }, 'Service account example', 'Service account example'],
]

describe('the audit page’s counted sentences', () => {
  afterEach(async () => { await setLocale('en') })

  it.each(SENTENCES)('%s with %o', async (key, params, en, it_) => {
    await setLocale('en')
    expect(resolveMessage(key, { params, source: 'app' })).toBe(en)
    await setLocale('it')
    expect(resolveMessage(key, { params, source: 'app' })).toBe(it_)
  })
})
