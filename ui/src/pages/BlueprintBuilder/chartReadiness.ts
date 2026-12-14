/**
 * What the Blueprint Builder tells an author a chart will be checked for — the readiness panel's
 * model. Pure: the held chart's files and its architecture, nothing else.
 *
 * ADVICE, NEVER A GATE. Publish stays what it was (a render with no problems arms it). These rows
 * only let an author learn the bar while authoring instead of at onboarding.
 *
 * ONLY WHAT IS READ TODAY IS CHECKED. Outcome, readiness and the values schema are computed from the
 * files the draft already holds. "Prerequisites declared" and "follows platform contract v2" need a
 * declaration and a section check the builder does not read, so they are `unchecked` — said as not
 * checked here, never as a pass or a failure the builder cannot back.
 */
import { VALUES_SCHEMA_PATH } from '../../components/Agentiko/blueprintDraft'

import type { ChartArchitecture } from './architecture'
import { defaultReadiness } from './readyWhen'

export type ReadinessState = 'met' | 'unmet' | 'unchecked'

export type ReadinessCriterion = 'outcome' | 'readiness' | 'prerequisites' | 'schema' | 'contract'

export interface ReadinessRow {
  criterion: ReadinessCriterion
  state: ReadinessState
  /** Facts the sentence is built from — the panel picks the catalog key from `criterion` + `variant`. */
  variant: string
  values: Record<string, string | number>
  /** The resource the "Fix it" action selects, or the form editor when `fix` is `form`. */
  fix?: { kind: 'node'; id: string } | { kind: 'form' }
}

export interface ChartReadiness {
  /** The rows that count toward the bar. */
  required: ReadinessRow[]
  /** Listed apart: not part of any badge. */
  optional: ReadinessRow[]
}

/** A node declares when it is ready if it says so, or its class or kind has a meaning of ready. */
const declaresReadiness = (node: ChartArchitecture['resources'][number]): boolean =>
  Boolean(node.readyWhen) || defaultReadiness(node) !== null

/** Shims live outside the sequence: they render while a legacy reference exists, whatever the state. */
const sequenced = (architecture: ChartArchitecture) => architecture.resources.filter((node) => !node.lifecycle)

const outcomeRow = (architecture: ChartArchitecture | null): ReadinessRow => {
  if (!architecture) {
    return { criterion: 'outcome', state: 'unchecked', values: {}, variant: 'no-architecture' }
  }
  const nodes = sequenced(architecture)
  const wired = nodes.some((node) => (node.dependsOn ?? []).length > 0)
  if (nodes.length >= 2 && wired) {
    return { criterion: 'outcome', state: 'met', values: { count: nodes.length }, variant: 'met' }
  }
  return { criterion: 'outcome', state: 'unmet', values: { count: nodes.length }, variant: nodes.length < 2 ? 'single' : 'unwired' }
}

const readinessRow = (architecture: ChartArchitecture | null): ReadinessRow => {
  if (!architecture) {
    return { criterion: 'readiness', state: 'unchecked', values: {}, variant: 'no-architecture' }
  }
  const nodes = sequenced(architecture)
  const missing = nodes.filter((node) => !declaresReadiness(node))
  if (!nodes.length) {
    return { criterion: 'readiness', state: 'unmet', values: { declared: 0, total: 0 }, variant: 'none' }
  }
  if (!missing.length) {
    return { criterion: 'readiness', state: 'met', values: { declared: nodes.length, total: nodes.length }, variant: 'met' }
  }
  return {
    criterion: 'readiness',
    fix: { id: missing[0].id, kind: 'node' },
    state: 'unmet',
    values: { declared: nodes.length - missing.length, ids: missing.map((node) => node.id).join(', '), total: nodes.length },
    variant: missing.length === 1 ? 'one' : 'many',
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const schemaRow = (schemaText: string | undefined): ReadinessRow => {
  if (schemaText === undefined) {
    return { criterion: 'schema', fix: { kind: 'form' }, state: 'unmet', values: {}, variant: 'absent' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(schemaText)
  } catch {
    return { criterion: 'schema', fix: { kind: 'form' }, state: 'unmet', values: { path: VALUES_SCHEMA_PATH }, variant: 'invalid' }
  }
  const properties = isRecord(parsed) && isRecord(parsed.properties) ? Object.keys(parsed.properties) : []
  if (!properties.length) {
    return { criterion: 'schema', fix: { kind: 'form' }, state: 'unmet', values: {}, variant: 'empty' }
  }
  const required = isRecord(parsed) && Array.isArray(parsed.required) ? parsed.required.filter((name) => typeof name === 'string').length : 0
  return { criterion: 'schema', state: 'met', values: { inputs: properties.length, required }, variant: 'met' }
}

export const chartReadiness = (architecture: ChartArchitecture | null, files: Record<string, string>): ChartReadiness => ({
  optional: [{ criterion: 'contract', state: 'unchecked', values: {}, variant: 'unchecked' }],
  required: [
    outcomeRow(architecture),
    readinessRow(architecture),
    { criterion: 'prerequisites', state: 'unchecked', values: {}, variant: 'unchecked' },
    schemaRow(files[VALUES_SCHEMA_PATH]),
  ],
})
