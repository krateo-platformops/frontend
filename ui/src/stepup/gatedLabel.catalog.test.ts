/**
 * Every gated action has a name in the viewer's language, also from a list that names it in English only (no `labelKey`): the platform's
 * installation writes such a list, and its names ended up inside Italian sentences ("Changing a role richiede una nuova verifica").
 */
import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from '../i18n'
import en from '../i18n/en.json'
import itCatalog from '../i18n/it.json'

import { gatedLabelOf } from './gatedLabel'

const PREFIX = 'app.stepup.action.'
const english = en as Record<string, string>
const italian = itCatalog as Record<string, string>
const keys = Object.keys(english).filter((key) => key.startsWith(PREFIX))

/** The list an installation ships (capability, English label), none with a labelKey. */
const SHIPPED: [string, string][] = [
  ['identity-lifecycle.access-request.decide', 'Approving or rejecting an access request'],
  ['blueprint.record.decide', 'Testing, approving or rejecting a blueprint version'],
  ['compositions.delete', 'Deleting a composition'],
  ['namespaces.delete', 'Deleting a namespace'],
  ['crds.delete', 'Deleting a resource definition'],
  ['rbac.roles.write', 'Changing a role'],
  ['rbac.rolebindings.write', 'Changing a role assignment'],
  ['rbac.clusterroles.write', 'Changing a cluster role'],
  ['rbac.clusterrolebindings.write', 'Changing a cluster role assignment'],
  ['secrets.write', 'Changing a secret'],
  ['admission.vap.write', 'Changing an admission policy'],
  ['admission.vapbindings.write', 'Changing an admission policy binding'],
  ['admission.webhooks.validating.write', 'Changing a validating webhook'],
  ['admission.webhooks.mutating.write', 'Changing a mutating webhook'],
  ['installer.write', 'Changing the platform installation'],
  ['pods.exec', 'Opening a shell in a container'],
  ['pods.attach', 'Attaching to a container'],
]

afterEach(async () => { await setLocale('en') })

describe('gated action names', () => {
  it.each(keys)('%s: the Italian name, from the capability alone', async (key) => {
    await setLocale('it')
    const capability = key.slice(PREFIX.length)
    expect(italian[key]).toBeTruthy()
    expect(italian[key]).not.toBe(english[key])
    expect(gatedLabelOf({ capability, label: english[key] })).toBe(italian[key])
    expect(gatedLabelOf({ capability })).toBe(italian[key])
  })
  it.each(SHIPPED)('%s as the installation lists it: Italian', async (capability, label) => {
    await setLocale('it')
    const key = `${PREFIX}${capability.replace(/\./g, '-')}`
    expect(gatedLabelOf({ capability, label })).toBe(italian[key])
  })
  it('a name an installation chose for itself is kept', async () => {
    await setLocale('it')
    expect(gatedLabelOf({ capability: 'rbac.roles.write', label: 'Editing a team role' })).toBe('Editing a team role')
  })
  it('a capability the catalog does not know: its label', async () => {
    await setLocale('it')
    expect(gatedLabelOf({ capability: 'something.else.write', label: 'Doing something else' })).toBe('Doing something else')
  })
  it('control: the list is not empty', () => { expect(keys.length).toBeGreaterThan(15) })
})
