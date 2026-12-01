/**
 * A cancel is the person's answer, and says so in a field: the provider tells it from a refusal by
 * `compiled.cancelled`, not by the words of the denial ("publish cancelled — …"), so it does not depend on
 * that sentence staying as it is, or on its language.
 */
import { describe, expect, it, vi } from 'vitest'

import { wrapAsConfigMapTemplate } from '../../pages/BlueprintBuilder/architecture'

import { createBlueprintDraftStore } from './blueprintDraftStore'
import { runDraftPublish, type PublishDraftDeps } from './publishDraft'
import type * as PublishTargetFormModule from './publishTargetForm'

vi.mock('./publishTargetForm', async (importOriginal) => {
  const actual = await importOriginal<typeof PublishTargetFormModule>()
  return { ...actual, askPublishDestination: vi.fn(() => Promise.resolve(null)) }
})

const TEMPLATES = 2

const DESCRIPTOR = [
  'apiVersion: architecture.krateo.io/v1alpha1',
  'kind: ChartArchitecture',
  'chart: cancel-chart',
  'resources:',
  '  - id: cm-0',
  '    class: native',
  '    apiVersion: v1',
  '    kind: ConfigMap',
  '    template: templates/cm-0.yaml',
  // The template names its object with a literal, so the node's name is that literal as Helm reads it.
  `    name: '"cm-0"'`,
  '',
].join('\n')

/** A clean chart well past the old ten-file line: the standard files plus twenty templates. */
const chart = (): Record<string, string> => {
  const files: Record<string, string> = {
    'Chart.yaml': 'apiVersion: v2\nname: cancel-chart\nversion: 0.1.0\n',
    'templates/architecture.yaml': wrapAsConfigMapTemplate(DESCRIPTOR, 'cancel-chart'),
    'values.schema.json': JSON.stringify({ properties: { replicas: { default: 1, type: 'integer' } }, type: 'object' }),
    'values.yaml': 'replicas: 1\n',
  }
  for (let index = 0; index < TEMPLATES; index += 1) {
    files[`templates/cm-${index}.yaml`] = `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: cm-${index}\n`
  }
  return files
}

const deps = (): PublishDraftDeps => {
  const store = createBlueprintDraftStore()
  store.set(chart(), 'blueprint')
  return {
    blueprintGate: { evaluate: () => ({ allowed: true, reason: null }) },
    blueprintStore: store,
    builderTargets: { blueprint: { owner: 'krateo-blueprints', repo: 'cancel-chart' }, blueprintTemplate: { owner: '', repo: '' }, page: { owner: 'krateo-platformops', repo: 'portal' } },
    origin: { prompt: null, sessionId: null },
  } as unknown as PublishDraftDeps
}

describe('runDraftPublish — the person closes the destination form', () => {
  it('is a cancel, by field: nothing was written, and the denial is marked cancelled', async () => {
    const outcome = await runDraftPublish(deps(), { verb: 'publishBlueprint' })
    expect(outcome.compiled.cancelled).toBe(true)
    expect(outcome.compiled.ops).toBeNull()
    expect(outcome.compiled.denial).toBe('publish cancelled — destination not confirmed')
  })
})
