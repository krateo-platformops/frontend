/**
 * The SERVED API VERSION of a controller's Kinds, pinned (frontend#405 round 2). Pure: no React, no
 * network, and no import of the builder modules — the draft store calls `pinServedVersion` on every
 * write of a controller draft, and the store is below them.
 *
 * WHY IT IS PINNED. oasgen-provider derives the version it serves a Kind under from ONE place: the
 * OpenAPI document's `info.version` (render.TargetVersion → crdgen.NormalizeVersionName, so "1.0.27"
 * is served as v1-0-27). A vendor that bumps its spec — 1.0.27 → 1.0.28 — therefore makes the next
 * release serve a NEW version beside the old one, and oasgen prunes the previous non-stored version:
 * every manifest pinned to `<group>/v1-0-27` stops applying. The document's version describes the
 * vendor's API, not the Kind's, so the held document says `v1alpha1` and the Kinds are served as
 * `<group>/v1alpha1` whatever the vendor calls its release.
 *
 * ONE FUNCTION, EVERY WRITE. `pinServedVersion` is called from the draft store's `settle`, which every
 * write of a held controller passes through — the Start modal and the agent's controllerStart (store.set),
 * every inspector / canvas / palette gesture and every agent verb (store.applyFiles), a hand edit in
 * Chart files (store.updateFile), an Undo and a Resume. None of them can hold a document whose
 * info.version is anything else. The lint refuses one regardless (`servedVersionProblems`), in case
 * a tree is read that never went through the store.
 *
 * WHAT IS KEPT. The version the document came with goes into Chart.yaml as
 * `controller.builders.krateo.io/source-spec-version` — a record of it, not a lock — and the
 * ConfigMap carries a comment saying why its document says v1alpha1. What a publish LOCKS is the
 * ConfigMap's info.version (controllerLocks.ts lockedSnapshot), like the kind and the group.
 *
 * ONLY A CONTROLLER NEVER PUBLISHED IS PINNED TO v1alpha1. One published before this pinning existed
 * serves its vendor's version (`1.0.27` → `v1-0-27`), and its manifests are written against that:
 * pinning it would move them. Its lock (completed from the held document when the record predates
 * the servedVersion lock and the held tree is still the rendered one) names the published version,
 * and `pinServedVersion` holds the document to THAT. When the held tree changed since it rendered,
 * the version is unknown: the document is left alone and Publish is refused until a Preview.
 *
 * WHEN oasgen GROWS A FIELD FOR IT. oasgen may add `spec.resource.version` to the RestDefinition (the
 * version stated on the resource instead of read from the document). When it ships, switch HERE:
 * write `version: v1alpha1` on each RestDefinition (controllerChart.ts planPlaceGroup, beside
 * resourceGroup) and stop rewriting info.version — the document can then stay byte-for-byte the
 * vendor's. Until then the document is the only lever.
 */
import { dump, load } from 'js-yaml'

import { asRecord } from '../../components/Agentiko/kogRestDefSchema'

import { diag, renderEnglish, renderEnglishAll, type Diagnostic } from './diagnostic'

/** The version every Kind of a controller is served under. */
export const SERVED_VERSION = 'v1alpha1'

/** On Chart.yaml: the info.version the document had before it was pinned. */
export const SOURCE_SPEC_VERSION_ANNOTATION = 'controller.builders.krateo.io/source-spec-version'

/** The chart's Chart.yaml (blueprintDraft.ts CHART_YAML_PATH — not imported, to keep this module a leaf). */
const CHART_YAML = 'Chart.yaml'

/** templates/configmap-oas-<name>.yaml — the files that hold the document (controllerChart.ts CONFIGMAP_PATH). */
export const CONFIGMAP_PATH = /^templates\/configmap-oas-[a-z0-9-]+\.yaml$/

/**
 * `{{` in a document is text, not a template action — escaped the way Go templates spell a literal,
 * so Helm renders the document byte for byte. `}}` outside an action is already literal.
 */
export const HELM_LITERAL_OPEN = '{{`{{`}}'
export const escapeHelm = (text: string): string => text.split('{{').join(HELM_LITERAL_OPEN)
export const unescapeHelm = (text: string): string => text.split(HELM_LITERAL_OPEN).join('{{')

/** The comment a held OAS ConfigMap starts with — what a reader of the file needs to know about info.version. */
export const SERVED_VERSION_COMMENT = [
  `# info.version of the document below is pinned to ${SERVED_VERSION}: oasgen-provider serves each Kind`,
  '# under the version it reads there, and a vendor bump (1.0.27 -> 1.0.28) would serve a new version and',
  '# prune the old one, breaking every manifest pinned to it. The vendor\'s own version is kept in',
  `# Chart.yaml as ${SOURCE_SPEC_VERSION_ANNOTATION}. The Controller Builder rewrites it on every edit.`,
].join('\n')

const yaml = (value: unknown): string => dump(value, { lineWidth: -1, noRefs: true, sortKeys: false })

/** A document's info.version as text (an unquoted YAML `version: 1.0` is a number), or null. */
export const specInfoVersion = (doc: unknown): string | null => {
  const version = asRecord(asRecord(doc)?.info)?.version
  if (typeof version === 'number') { return String(version) }
  return typeof version === 'string' ? version : null
}

/** The document with info.version set to the served version, or to `version` (info created when absent). */
export const pinDocVersion = <T extends Record<string, unknown>>(doc: T, version: string = SERVED_VERSION): T => ({
  ...doc,
  info: { ...(asRecord(doc.info) ?? {}), version },
})

/** Parse a document text the way it was written: JSON when it opens with `{`, YAML otherwise. */
const parseDocument = (text: string): { doc: Record<string, unknown>; json: boolean } | null => {
  const json = text.trimStart().startsWith('{')
  try {
    const doc = asRecord(json ? JSON.parse(text) : load(text))
    return doc ? { doc, json } : null
  } catch {
    return null
  }
}

/** A ConfigMap's text with the comment at its head, once. */
const withComment = (text: string): string => (text.startsWith(SERVED_VERSION_COMMENT) ? text : `${SERVED_VERSION_COMMENT}\n${text}`)

/** One ConfigMap pinned to `target`: its new text and the versions it carried, or null when nothing needed pinning. */
const pinConfigMap = (text: string, target: string): { text: string; sources: string[] } | null => {
  let configMap: Record<string, unknown> | null
  try {
    configMap = asRecord(load(text))
  } catch {
    return null
  }
  const data = asRecord(configMap?.data)
  if (!configMap || !data) { return null }
  const sources: string[] = []
  const nextData: Record<string, unknown> = { ...data }
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') { continue }
    const parsed = parseDocument(unescapeHelm(value))
    // Only an OpenAPI document is touched — any other key the ConfigMap carries is left alone.
    if (!parsed || (parsed.doc.openapi === undefined && parsed.doc.swagger === undefined)) { continue }
    const version = specInfoVersion(parsed.doc)
    if (version === target) { continue }
    sources.push(version ?? '')
    const pinned = pinDocVersion(parsed.doc, target)
    nextData[key] = escapeHelm(parsed.json ? `${JSON.stringify(pinned, null, 2)}\n` : yaml(pinned))
  }
  if (!sources.length) { return null }
  const pinnedText = yaml({ ...configMap, data: nextData })
  // The comment explains v1alpha1; a document held to a pre-pinning published version carries none.
  return { sources, text: target === SERVED_VERSION ? withComment(pinnedText) : pinnedText }
}

/** Chart.yaml with the source-version annotation set (unchanged text when it already says so, or does not read). */
const annotateChart = (text: string, source: string): string => {
  let chart: Record<string, unknown> | null
  try {
    chart = asRecord(load(text))
  } catch {
    return text
  }
  if (!chart) { return text }
  const annotations = { ...(asRecord(chart.annotations) ?? {}) }
  if (annotations[SOURCE_SPEC_VERSION_ANNOTATION] === source) { return text }
  annotations[SOURCE_SPEC_VERSION_ANNOTATION] = source
  return yaml({ ...chart, annotations })
}

/**
 * THE one function: every held OAS ConfigMap's document says info.version v1alpha1, and the version it
 * said before is kept on Chart.yaml. A tree that needs nothing is returned as the same object, byte for
 * byte; a ConfigMap that does not read is left for the lint to name.
 *
 * PUBLISHED: `lockedVersion` names the version a ConfigMap's document was published under, and the
 * document is held to THAT (a re-import or a hand edit is put back), with nothing kept on Chart.yaml
 * unless it is v1alpha1. `null` — published, but which version is unknown — leaves the document alone
 * for Publish to refuse; `undefined` — never published — pins it to v1alpha1.
 */
export const pinServedVersion = (
  files: Record<string, string>,
  lockedVersion: (configMapPath: string) => string | null | undefined = () => undefined,
): Record<string, string> => {
  let next: Record<string, string> | null = null
  let source: string | null = null
  for (const path of Object.keys(files).filter((entry) => CONFIGMAP_PATH.test(entry)).sort()) {
    const locked = lockedVersion(path)
    if (locked === null) { continue }
    const target = locked ?? SERVED_VERSION
    const pinned = pinConfigMap(files[path], target)
    if (!pinned) { continue }
    next = { ...(next ?? files), [path]: pinned.text }
    if (target === SERVED_VERSION) { source = source ?? pinned.sources.find((entry) => entry !== '') ?? null }
  }
  if (!next) { return files }
  if (source !== null && typeof next[CHART_YAML] === 'string') {
    next[CHART_YAML] = annotateChart(next[CHART_YAML], source)
  }
  return next
}

/** The source version Chart.yaml records, or null. */
export const sourceSpecVersion = (chartText: string | undefined): string | null => {
  try {
    const value = asRecord(asRecord(load(chartText ?? ''))?.annotations)?.[SOURCE_SPEC_VERSION_ANNOTATION]
    return typeof value === 'string' && value ? value : null
  } catch {
    return null
  }
}

/** The lint's half: each held document whose info.version is not the served version (a published one is the lock's to judge). */
export const servedVersionDiagnostics = (path: string, doc: Record<string, unknown>, published = false): Diagnostic[] => {
  const version = specInfoVersion(doc)
  return published || version === SERVED_VERSION
    ? []
    : [diag('served.version-mismatch', { annotation: SOURCE_SPEC_VERSION_ANNOTATION, path, served: SERVED_VERSION, version: version === null ? 'unset' : JSON.stringify(version) })]
}

export const servedVersionProblems = (path: string, doc: Record<string, unknown>, published = false): string[] =>
  renderEnglishAll(servedVersionDiagnostics(path, doc, published))

/** What a Resume says when holding an unpublished controller pinned its document (the record is rewritten on its next save). */
export const pinnedOnResumeDiagnostic = (files: Record<string, string>): Diagnostic => {
  const source = sourceSpecVersion(files[CHART_YAML])
  return diag('served.resumed', { hasSource: source ? 'yes' : 'no', served: SERVED_VERSION, source: source ?? '' })
}

export const pinnedOnResumeSentence = (files: Record<string, string>): string => renderEnglish(pinnedOnResumeDiagnostic(files))

/** True when the held document serves under a version other than v1alpha1 — a controller published before the pinning. */
export const publishedBeforePinning = (heldVersion: string | null): boolean => heldVersion !== null && heldVersion !== SERVED_VERSION

/**
 * The CRD version name oasgen serves a document's info.version under — plumbing crdgen
 * NormalizeVersionName: lower-cased, every run of non-alphanumerics a `-`, trimmed, and a `v` before a
 * leading digit (`1.0.27` → `v1-0-27`, `v1alpha1` → `v1alpha1`).
 */
export const crdVersionName = (version: string): string => {
  const normalized = version.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return /^[0-9]/.test(normalized) ? `v${normalized}` : normalized
}

/**
 * The API a controller's Kinds are served under, as every surface says it (inspector, Preview, the
 * agent's summary): `<group>/v1alpha1`, with what the vendor's document said when it was pinned; or,
 * for a controller published before the pinning, the version it really serves (`<group>/v1-0-27`).
 */
export const servedAsDiagnostic = (group: string, heldVersion: string | null, sourceVersion: string | null): Diagnostic => {
  if (heldVersion !== null && publishedBeforePinning(heldVersion)) {
    return diag('served.as.published-before', { group, version: crdVersionName(heldVersion) })
  }
  return sourceVersion
    ? diag('served.as.pinned-source', { group, served: SERVED_VERSION, source: sourceVersion })
    : diag('served.as.pinned', { group, served: SERVED_VERSION })
}

export const servedAsText = (group: string, heldVersion: string | null, sourceVersion: string | null): string =>
  renderEnglish(servedAsDiagnostic(group, heldVersion, sourceVersion))

// ── what a publish locked (controllerLocks.ts keeps the lock; these read it, and stay leaf-safe) ──

/** A controller's lock as controllerLocks.ts snapshots it, by path. */
type ServedVersionLock = Readonly<Record<string, Record<string, unknown>>> | null | undefined

/** On a lock's ConfigMap entry: published before the served version was locked, and the held tree no longer proves which. */
export const SERVED_VERSION_UNKNOWN = 'servedVersionUnknown'

/** The version the lock holds a document's Kinds to, or null when the controller was never published (or it is unknown). */
export const lockedServedVersion = (locked: ServedVersionLock, configMapPath: string): string | null => {
  const value = locked?.[configMapPath]?.servedVersion
  return typeof value === 'string' ? value : null
}

/** True when the lock says the document was published but its served version is not known. */
export const servedVersionUnknown = (locked: ServedVersionLock, configMapPath: string): boolean =>
  locked?.[configMapPath]?.[SERVED_VERSION_UNKNOWN] === true
