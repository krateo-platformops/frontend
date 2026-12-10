/**
 * Texts that used to be module-level constants were fixed at import, in English, whatever language the person
 * chose. One per area: each is read AFTER the language is set to Italian and must come out Italian.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveWorkbench } from '../builders/host/workbenches'
import { rateLimitMessage, streamLostNotice } from '../components/Agentiko/transport'
import { whatWillBeSent } from '../components/BlastRadius/ActionConfirmation'
import { paletteRaDenied } from '../pages/BlueprintBuilder/blueprintPalette'
import { controllerEmpty } from '../pages/ControllerBuilder/ControllerEmptyState'

import { getLocale, setLocale } from './locale'

beforeEach(async () => { await setLocale('it') })
afterEach(async () => { await setLocale('en') })

describe('texts read after the language is set follow it', () => {
  it('Agentiko notices', () => {
    expect(getLocale()).toBe('it')
    expect(rateLimitMessage()).toMatch(/temporaneamente limitato/)
    expect(streamLostNotice()).toMatch(/Connessione persa/)
  })

  it('action confirmation', () => { expect(whatWillBeSent()).toBe('Cosa verrà inviato') })

  it('blueprint builder palette', () => { expect(paletteRaDenied()).toMatch(/Non hai il permesso/) })

  it('controller builder empty state', () => { expect(controllerEmpty()).toMatch(/Nessun controller aperto/) })

  it('builder host workbench summary', () => {
    const resolved = resolveWorkbench('page')
    expect(resolved.ok && resolved.plugin.summary).toMatch(/^Scrivi una pagina/)
  })
})
