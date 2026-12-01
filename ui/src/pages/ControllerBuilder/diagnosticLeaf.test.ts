/**
 * The leaf modules' diagnostics against the English they replaced. The fixture
 * (__fixtures__/diagnostic-english.leaf.json) was captured from the sentence-building functions BEFORE
 * they were refactored; every case here builds the same inputs and must render the same bytes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { lockedChangeDiagnostics, lockedChangeDiagnosticsOf, lockedDiagnostic, servedVersionUnknownDiagnostics } from './controllerLocks'
import { askedOnCreateDiagnostic } from './controllerModel'
import { renderDiagnostic, renderEnglish, type Diagnostic } from './diagnostic'
import { diag } from './diagnostic'
import { immutableFieldDiff } from './immutableDiff'
import { pinnedOnResumeDiagnostic, servedAsDiagnostic, servedVersionDiagnostics } from './servedVersion'
import { urlCredentialDiagnostic } from './urlCredential'

const before = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'diagnostic-english.leaf.json'), 'utf8')) as Record<string, string>

const CM = 'templates/configmap-oas-x.yaml'
const published = { spec: { resource: { identifiers: ['id'], kind: 'Pet' }, resourceGroup: 'pet' } }
const draft = { spec: { resource: { identifiers: ['name'], kind: 'Pet' }, resourceGroup: 'pet' } }
const SOURCE_CHART = 'name: x\nversion: 0.1.0\nannotations:\n  controller.builders.krateo.io/source-spec-version: "1.0.27"\n'
const NEW_VERSION_CM = `data:\n  openapi.json: '{"openapi":"3.0.0","info":{"title":"t","version":"v2"},"paths":{}}'\n`

const cases: Record<string, Diagnostic> = {
  'immutable.sentence': immutableFieldDiff(published, draft)[0].diagnostic,
  'immutable.sentence-unset': immutableFieldDiff(published, { spec: { resource: {}, resourceGroup: 'pet' } }).find((change) => change.field === 'kind')!.diagnostic,
  'locked.changes-of': lockedChangeDiagnosticsOf('p', draft, { p: { identifiers: ['id'], kind: 'Pet', resourceGroup: 'pet' } })[0],
  'locked.changes-of-nokind': lockedChangeDiagnosticsOf('p', { spec: { resource: { identifiers: ['name'] }, resourceGroup: 'pet' } }, { p: { identifiers: ['id'], resourceGroup: 'pet' } })[0],
  'locked.sentence': lockedDiagnostic('Pet', 'identifiers', ['id'], ['name']),
  'locked.sentence-unset': lockedDiagnostic('Pet', 'kind', undefined, 'Dog'),
  'locked.unknown': servedVersionUnknownDiagnostics({ [CM]: '' }, { [CM]: { servedVersionUnknown: true } })[0],
  'locked.version': lockedChangeDiagnostics({ [CM]: NEW_VERSION_CM }, { [CM]: { servedVersion: 'v1alpha1' } })[0],
  'model.asked-on-create': askedOnCreateDiagnostic('petId'),
  'served.as-before': servedAsDiagnostic('g.io', '1.0.27', null),
  'served.as-pinned': servedAsDiagnostic('g.io', 'v1alpha1', null),
  'served.as-pinned-source': servedAsDiagnostic('g.io', 'v1alpha1', '1.0.27'),
  'served.problem-unset': servedVersionDiagnostics('templates/cm.yaml', {})[0],
  'served.problem-vendor': servedVersionDiagnostics('templates/cm.yaml', { info: { version: '1.0.27' } })[0],
  'served.resume-plain': pinnedOnResumeDiagnostic({}),
  'served.resume-source': pinnedOnResumeDiagnostic({ 'Chart.yaml': SOURCE_CHART }),
  'url.query-one': urlCredentialDiagnostic('https://x.test/a?api_key=1')!,
  'url.query-two': urlCredentialDiagnostic('https://x.test/a?api_key=1&token=2&token=3')!,
  'url.shown': diag('url.hidden'),
  'url.userinfo': urlCredentialDiagnostic('https://u:p@x.test/a')!,
}

/**
 * Changed on purpose, and the only one. The capture holds "every this Kind it serves", the grammar slip of
 * a sentence that substituted its own fallback ("this Kind") into a slot that already had a "this". It now
 * says "every resource it serves" when the Kind is not known. Every other sentence is as captured.
 */
const CHANGED_ON_PURPOSE: Record<string, string> = {
  'locked.changes-of-nokind': 'cannot update this Kind in place: identifiers is locked once published (["id"] → ["name"]). Changing it means deleting the RestDefinition — and every resource it serves — and recreating it; undo the change, or place a new Kind instead.',
}
const expected: Record<string, string> = { ...before, ...CHANGED_ON_PURPOSE }

describe('leaf diagnostics render the English they replaced', () => {
  it('covers every fixture entry, and nothing else', () => {
    expect(Object.keys(cases).sort()).toEqual(Object.keys(before).sort())
  })
  it.each(Object.keys(before))('%s', (name) => {
    expect(renderEnglish(cases[name])).toBe(expected[name])
    expect(renderDiagnostic(cases[name])).toBe(expected[name])
  })
})
