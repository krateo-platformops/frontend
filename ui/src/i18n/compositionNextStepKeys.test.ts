import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * The next-step sentence of a composition's (condition, status, reason) is a catalog entry named
 * `app.compositions.next-step.<type>-<status>-<reason>`, lowercased: the compositions page's chart
 * (helm/portal/templates/_reason-next-step-keys.tpl, generated from core-provider's ready-reasons table) emits
 * exactly these names. A name the chart emits that the catalog lacks shows its English fallback in an
 * Italian page and nothing says so, so the set is pinned here: a missing or extra key fails this list.
 */
const NEXT_STEP_KEYS = [
  'app.compositions.next-step.apiresolved-false-apiempty',
  'app.compositions.next-step.apiresolved-false-apipartiallyresolved',
  'app.compositions.next-step.apiresolved-false-authnerror',
  'app.compositions.next-step.apiresolved-false-authnrejected',
  'app.compositions.next-step.apiresolved-false-authnunreachable',
  'app.compositions.next-step.apiresolved-false-resolvefailed',
  'app.compositions.next-step.apiresolved-true-resolved',
  'app.compositions.next-step.apiresolved-unknown-stageoutcomesunknown',
  'app.compositions.next-step.chartrenderable-false-inspectorrejected',
  'app.compositions.next-step.chartrenderable-false-inspectorunavailable',
  'app.compositions.next-step.chartrenderable-false-templaterefused',
  'app.compositions.next-step.chartrenderable-false-unservedkind',
  'app.compositions.next-step.chartrenderable-false-valuesschemaviolation',
  'app.compositions.next-step.chartrenderable-true-renderable',
  'app.compositions.next-step.chartrenderable-unknown-grantnotsettled',
  'app.compositions.next-step.rbaccomplete-false-applyfailed',
  'app.compositions.next-step.rbaccomplete-false-grantrefused',
  'app.compositions.next-step.rbaccomplete-false-namespaceterminating',
  'app.compositions.next-step.rbaccomplete-true-applied',
  'app.compositions.next-step.rbaccomplete-unknown-grantorunavailable',
  'app.compositions.next-step.rbaccomplete-unknown-grantpending',
  'app.compositions.next-step.rbaccomplete-unknown-notevaluated',
  'app.compositions.next-step.ready-false-createoutcomeunanswerable',
  'app.compositions.next-step.ready-false-createoutcomeunknown',
  'app.compositions.next-step.ready-false-createoutcomeunresolved',
  'app.compositions.next-step.ready-false-createwithheldbypolicy',
  'app.compositions.next-step.ready-false-creating',
  'app.compositions.next-step.ready-false-degraded',
  'app.compositions.next-step.ready-false-deleting',
  'app.compositions.next-step.ready-false-deletionwaitsoncreateoutcome',
  'app.compositions.next-step.ready-false-helmoperationinprogress',
  'app.compositions.next-step.ready-false-hooksmaynothaverun',
  'app.compositions.next-step.ready-false-installfailing',
  'app.compositions.next-step.ready-false-pendinghelmoperation',
  'app.compositions.next-step.ready-false-recoverywithheldbypolicy',
  'app.compositions.next-step.ready-false-unavailable',
  'app.compositions.next-step.ready-true-available',
  'app.compositions.next-step.ready-true-availablepartialcoverage',
  'app.compositions.next-step.ready-true-reconcilegracefullypaused',
  'app.compositions.next-step.ready-true-reconcilepaused',
  'app.compositions.next-step.ready-true-updatewithheldbypolicy',
  'app.compositions.next-step.ready-unknown-childrenforbidden',
  'app.compositions.next-step.ready-unknown-childrennotobserved',
  'app.compositions.next-step.ready-unknown-grantnotsettled',
  'app.compositions.next-step.ready-unknown-inventorynotrecorded',
  'app.compositions.next-step.ready-unknown-notobserved',
  'app.compositions.next-step.ready-unknown-observefailed',
  'app.compositions.next-step.ready-unknown-reconcilegracefullypaused',
  'app.compositions.next-step.ready-unknown-zeroevidence',
  'app.compositions.next-step.synced-false-deletionpolicyinvalid',
  'app.compositions.next-step.synced-false-gracefulpausepending',
  'app.compositions.next-step.synced-false-managementpolicyinvalid',
  'app.compositions.next-step.synced-false-reconciledeferred',
  'app.compositions.next-step.synced-false-reconcileerror',
  'app.compositions.next-step.synced-false-reconcilegracefullypaused',
  'app.compositions.next-step.synced-false-reconcilepaused',
  'app.compositions.next-step.synced-true-reconcilesuccess',
  'app.compositions.next-step.synced-unknown-notobserved',
]

const namesIn = (catalog: Record<string, string>) => Object.keys(catalog).filter((key) => key.startsWith('app.compositions.next-step.')).sort()

describe('the composition next-step keys', () => {
  it('are exactly the fixed list, in English', () => {
    expect(namesIn(en as Record<string, string>)).toEqual([...NEXT_STEP_KEYS].sort())
  })

  it('are exactly the fixed list, in Italian, each with a sentence', () => {
    expect(namesIn(it_ as Record<string, string>)).toEqual([...NEXT_STEP_KEYS].sort())
    for (const key of NEXT_STEP_KEYS) { expect((it_ as Record<string, string>)[key].length, key).toBeGreaterThan(10) }
  })
})
