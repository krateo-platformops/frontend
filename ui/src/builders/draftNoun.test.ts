import { beforeAll, describe, expect, it } from 'vitest'

import { loadCatalog } from '../i18n/i18n'
import { resolveMessage } from '../i18n/resolve'

import { draftKindNames, draftKindPlugin } from './draftKinds'
import { draftNoun, sentenceCase } from './draftNoun'

// The browser's language is fetched before the first paint in the app (startup.ts); the tests that start in Italian do the same.
beforeAll(async () => { await loadCatalog('it') })

/**
 * The UI text names a draft kind through the catalog (`app.common.noun.<kind>.<form>`), so a language
 * can put its own article and gender around the noun. The English the agent-facing refusals use
 * (`nouns`) stays in code; this keeps the two spellings of the same words from drifting apart.
 */
describe('draft-kind nouns in the catalog', () => {
  it('has the same English as the nouns the code carries, for every kind', () => {
    const kinds = draftKindNames()
    expect(kinds.length).toBeGreaterThan(0)
    for (const kind of kinds) {
      const plugin = draftKindPlugin(kind)
      expect(draftNoun(plugin, 'artifact'), kind).toBe(plugin.nouns.artifact)
      expect(draftNoun(plugin, 'short'), kind).toBe(plugin.nouns.short)
      expect(draftNoun(plugin, 'builder'), kind).toBe(sentenceCase(plugin.nouns.builder))
      expect(draftNoun(plugin, 'a'), kind).toMatch(/^an? /)
      expect(draftNoun(plugin, 'the'), kind).toBe(`the ${plugin.nouns.short}`)
      expect(draftNoun(plugin, 'this'), kind).toMatch(/^this /)
      expect(draftNoun(plugin, 'files-pane'), kind).toBe(`${sentenceCase(plugin.nouns.short)} files and Source`)
    }
  })

  it('has an Italian form for every English one; the forms with an article are not the English', () => {
    for (const kind of draftKindNames()) {
      const { nounKeys } = draftKindPlugin(kind)
      // `builder` is the product name ("Page Builder") and stays verbatim in every language.
      for (const form of ['a', 'artifact', 'the', 'this'] as const) {
        expect(resolveMessage(nounKeys[form], { locale: 'it' }), nounKeys[form]).not.toBe(resolveMessage(nounKeys[form], { locale: 'en' }))
      }
    }
  })
})
