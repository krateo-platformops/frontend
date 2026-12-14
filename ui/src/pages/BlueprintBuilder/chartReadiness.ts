/**
 * What the Blueprint Builder tells an author a chart will be checked for — the readiness panel's
 * model. Pure: the held chart's files and its architecture, nothing else.
 *
 * ADVICE, NEVER A GATE. Publish stays what it was (a render with no problems arms it). These rows
 * only let an author learn the bar while authoring instead of at onboarding.
 *
 * EVERY ROW IS READ FROM THE DRAFT. Outcome and readiness from the architecture file, the values schema
 * from values.schema.json, prerequisites from the `krateo.io/requires-*` annotations in Chart.yaml (the
 * vocabulary the platform's own charts use: `krateo.io/requires-core-provider: ">=0.30"`, with an optional
 * `-reason`), and platform contract v2 from the `blueprintContract` stanza in values.yaml. The contract row
 * counts the stanza's sections against the contract's nine; the full schema validation is the contract's
 * own validator, which runs in CI, and the row says so rather than claim a conformance it did not prove.
 */
import { load } from 'js-yaml'

import { CHART_YAML_PATH, VALUES_SCHEMA_PATH } from '../../components/Agentiko/blueprintDraft'

import type { ChartArchitecture } from './architecture'
import { defaultReadiness } from './readyWhen'

/** `partial`: an optional fact that is only part there (contract v2 with some sections). */
export type ReadinessState = 'met' | 'unmet' | 'unchecked' | 'partial'

export type ReadinessCriterion = 'outcome' | 'readiness' | 'prerequisites' | 'schema' | 'contract'

export interface ReadinessRow {
  criterion: ReadinessCriterion
  state: ReadinessState
  /** Facts the sentence is built from — the panel picks the catalog key from `criterion` + `variant`. */
  variant: string
  values: Record<string, string | number>
  /** The resource the "Fix it" action selects, or the form editor when `fix` is `form`. */
  fix?: { kind: 'node'; id: string } | { kind: 'form' } | { kind: 'file'; path: string }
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

/** A YAML file's top-level map, or null when it is absent, not YAML or not a map. */
const yamlMap = (text: string | undefined): Record<string, unknown> | null => {
  if (text === undefined) { return null }
  try {
    const parsed = load(text)
    return isRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

const REQUIRES = 'krateo.io/requires-'

/** The components Chart.yaml declares it needs: `krateo.io/requires-<component>` (a `-reason` is its note, not a need). */
const declaredRequirements = (chartYaml: string | undefined): string[] => {
  const annotations = yamlMap(chartYaml)?.annotations
  return isRecord(annotations)
    ? Object.keys(annotations).filter((key) => key.startsWith(REQUIRES) && !key.endsWith('-reason')).map((key) => key.slice(REQUIRES.length))
    : []
}

const groupOf = (apiVersion: string): string => (apiVersion.includes('/') ? apiVersion.slice(0, apiVersion.indexOf('/')) : '')

/**
 * Prerequisites declared. A chart that places a custom resource or a composition needs the operator or
 * provider that serves its kind, and must say so in Chart.yaml. One that places only native kinds needs
 * nothing beyond Kubernetes and is met.
 */
const prerequisitesRow = (architecture: ChartArchitecture | null, chartYaml: string | undefined): ReadinessRow => {
  const declared = declaredRequirements(chartYaml)
  if (declared.length) {
    return { criterion: 'prerequisites', state: 'met', values: { components: declared.join(', ') }, variant: 'met' }
  }
  if (!architecture) {
    return { criterion: 'prerequisites', state: 'unchecked', values: {}, variant: 'no-architecture' }
  }
  const external = sequenced(architecture).filter((node) => node.class !== 'native')
  if (!external.length) {
    return { criterion: 'prerequisites', state: 'met', values: {}, variant: 'none-needed' }
  }
  const groups = [...new Set(external.map((node) => groupOf(node.apiVersion)).filter(Boolean))]
  return {
    criterion: 'prerequisites',
    fix: { kind: 'file', path: CHART_YAML_PATH },
    state: 'unmet',
    values: { groups: groups.join(', ') },
    variant: 'missing',
  }
}

/** The nine sections the contract requires of a `blueprintContract` stanza (blueprint-contract schemas/v2). */
export const CONTRACT_SECTIONS = ['blueprint', 'identity', 'roleMapping', 'capabilities', 'sso', 'usage', 'health', 'tagging', 'ticketing'] as const

/** Platform contract v2, optional: how much of the `blueprintContract` stanza the values carry. */
const contractRow = (valuesYaml: string | undefined): ReadinessRow => {
  const values = yamlMap(valuesYaml)
  if (values && isRecord(values.serviceContract) && !isRecord(values.blueprintContract)) {
    return { criterion: 'contract', state: 'partial', values: {}, variant: 'legacy' }
  }
  const stanza = values && isRecord(values.blueprintContract) ? values.blueprintContract : null
  if (!stanza) {
    return { criterion: 'contract', state: 'partial', values: { total: CONTRACT_SECTIONS.length }, variant: 'absent' }
  }
  const missing = CONTRACT_SECTIONS.filter((section) => !isRecord(stanza[section]) && !Array.isArray(stanza[section]))
  const present = CONTRACT_SECTIONS.length - missing.length
  if (!missing.length && stanza.version === 'v2') {
    return { criterion: 'contract', state: 'met', values: { total: CONTRACT_SECTIONS.length }, variant: 'met' }
  }
  return {
    criterion: 'contract',
    state: 'partial',
    values: { missing: missing.join(', '), present, total: CONTRACT_SECTIONS.length },
    variant: missing.length ? 'missing' : 'version',
  }
}

export const chartReadiness = (architecture: ChartArchitecture | null, files: Record<string, string>): ChartReadiness => ({
  optional: [contractRow(files['values.yaml'])],
  required: [
    outcomeRow(architecture),
    readinessRow(architecture),
    prerequisitesRow(architecture, files[CHART_YAML_PATH]),
    schemaRow(files[VALUES_SCHEMA_PATH]),
  ],
})
