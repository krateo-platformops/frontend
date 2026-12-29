import { afterEach, describe, expect, it } from 'vitest'

import { type MessageParams, resolveMessage, setLocale } from '.'

/**
 * What a detail page says when it has nothing to show: refused (the caller's access does not let it read the object), gone, or not known; and a
 * composition held by its finalizer. The sentences are fixed texts (the area names the thing); the cluster, agent and deleting texts take parameters.
 */
const say = async (lang: 'en' | 'it', key: string, params: MessageParams = {}) => {
  await setLocale(lang)
  return resolveMessage(key, { params, source: 'app' })
}

describe('the detail pages’ refused, gone and not-known texts', () => {
  afterEach(async () => { await setLocale('en') })

  const areas = ['compositions', 'alerts', 'incidents', 'blueprints']
  it.each(areas.flatMap((area) => [[area, 'en'], [area, 'it']] as [string, 'en' | 'it'][]))('%s (%s): three different sentences, none empty, none the key', async (area, lang) => {
    const out = await Promise.all(['gone', 'refused', 'not-known'].map((state) => say(lang, `app.${area}.detail.${state}`)))
    expect(new Set(out).size).toBe(3)
    for (const text of out) { expect(text).not.toMatch(/^app\./) }
  })

  it('the composition sentences, English and Italian', async () => {
    expect(await say('en', 'app.compositions.detail.refused')).toBe('You can’t read this composition with your access.')
    expect(await say('it', 'app.compositions.detail.refused')).toBe('Non puoi leggere questa composition con il tuo accesso.')
    expect(await say('it', 'app.compositions.detail.gone')).toBe('Questa composition non esiste più.')
    expect(await say('it', 'app.compositions.detail.not-known')).toBe('Questa composition non esiste, oppure non puoi leggerla con il tuo accesso.')
  })

  it('the two sentences of an address that names a composition only', async () => {
    expect(await say('en', 'app.compositions.detail.not-found')).toBe('This composition doesn’t exist.')
    expect(await say('it', 'app.compositions.detail.not-found')).toBe('Questa composition non esiste.')
    expect(await say('en', 'app.compositions.detail.same-name')).toBe('More than one composition has this name. Which one do you mean?')
    expect(await say('it', 'app.compositions.detail.same-name')).toBe('Più composition hanno questo nome. Quale intendi?')
  })

  it('the cluster and agent texts carry their names', async () => {
    expect(await say('en', 'app.clusters.missing.gone', { name: 'edge', namespace: 'ops' })).toBe('There is no cluster named edge in ops. It may have been retired.')
    expect(await say('it', 'app.clusters.missing.refused', { namespace: 'ops' })).toBe('Non puoi leggere i cluster in ops con il tuo accesso.')
    expect(await say('en', 'app.agents.detail.empty-not-known', { name: 'a1', namespace: 'ops' })).toBe('No Agent named a1 is readable in namespace ops: it doesn’t exist, or your permissions don’t cover it.')
    expect(await say('it', 'app.agents.detail.empty-gone', { name: 'a1', namespace: 'ops' })).toBe('Nessun agente chiamato a1 esiste nel namespace ops.')
  })

  it('the agent gateway notice and the unreadable-policies alert', async () => {
    expect(await say('en', 'app.agents.policies.gateway-absent.title')).toBe('The agent gateway is not installed on this platform')
    expect(await say('it', 'app.agents.policies.gateway-absent.title')).toBe('Il gateway degli agenti non è installato su questa piattaforma')
    expect(await say('en', 'app.agents.policies.unreadable.description')).not.toContain('—')
    expect(await say('it', 'app.agents.policies.unreadable.description')).not.toContain('—')
  })

  it('the being-deleted notice names the time and what holds it', async () => {
    const held = { finalizers: 'composition.krateo.io/finalizer', since: '{moment:2026-12-22T10:39:38Z}' }
    expect(await say('en', 'app.compositions.detail.deleting.description', held)).toContain('held by composition.krateo.io/finalizer')
    expect(await say('it', 'app.compositions.detail.deleting.description', held)).toContain('trattenuta da composition.krateo.io/finalizer')
    expect(await say('en', 'app.compositions.detail.deleting.description-plain', held)).toBe('Deletion was requested {moment:2026-12-22T10:39:38Z}. It is going away.')
  })
})
