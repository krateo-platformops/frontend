/**
 * What a PUBLISHED controller may no longer change (split from controllerChart.ts): the snapshot a
 * publish takes of every RestDefinition's CEL-immutable fields and of the served version, and the
 * refusal sentences a change to one earns. Pure. Re-exported by controllerChart.ts.
 */
import { load } from 'js-yaml'

import { asRecord } from '../../components/Agentiko/kogRestDefSchema'

import { RESTDEFINITION_PATH } from './controllerModel'
import { diag, renderEnglish, renderEnglishAll, type Diagnostic } from './diagnostic'
import { IMMUTABLE_REST_DEF_FIELDS, immutableFieldDiff } from './immutableDiff'
import { parseOas } from './oasImport'
import { CONFIGMAP_PATH, SERVED_VERSION_UNKNOWN, servedVersionUnknown, specInfoVersion, unescapeHelm } from './servedVersion'

export { lockedServedVersion, SERVED_VERSION_UNKNOWN, servedVersionUnknown } from './servedVersion'

// ── locked once published ─────────────────────────────────────────────────────────────────────────

/**
 * What a PUBLISHED controller's RestDefinitions said about their CEL-immutable fields
 * (immutableDiff.ts: kind, resourceGroup, identifiers, configurationFields, additionalStatusFields,
 * excludedSpecFields), by path — and, under the OAS ConfigMap's path, the version its Kinds are
 * served under (servedVersion.ts: a change would serve a new version and prune the published one).
 * Taken when a publish lands and kept on the draft record, so a resumed draft still knows what it may
 * no longer change.
 */
export type LockedSnapshot = Record<string, Record<string, unknown>>

/** The held document's info.version, read from a ConfigMap's text (null when it does not read). */
const configMapVersion = (text: string | undefined): string | null => {
  try {
    const data = asRecord(asRecord(load(text ?? ''))?.data) ?? {}
    const raw = Object.values(data).find((value): value is string => typeof value === 'string')
    const read = raw ? parseOas(unescapeHelm(raw)) : null
    return read?.ok ? specInfoVersion(read.documents[0].doc) : null
  } catch {
    return null
  }
}

/**
 * A lock as a RESUMED record carries it, completed. A controller published before the served version
 * was locked has no ConfigMap entry. When the held tree is still the one that rendered (`trusted`: the
 * record's renderedHash is the tree's), its document is the one that was published, so its
 * info.version (`1.0.27`, served as `v1-0-27`) IS the published version — recorded here so it is
 * locked like any other, and never pinned to v1alpha1 (blueprintDraftStore settle). When the tree was
 * edited since, nothing is guessed: the entry says the version is unknown, the store leaves the
 * document alone, and Publish is refused (servedVersionUnknownProblems) until a Preview of the tree
 * completes it. A lock that names a version, or a tree with no readable document, is left as it is.
 */
export const completeLockedSnapshot = (locked: LockedSnapshot, files: Readonly<Record<string, string>>, trusted: boolean): LockedSnapshot => {
  let next: LockedSnapshot | null = null
  for (const path of Object.keys(files).filter((entry) => CONFIGMAP_PATH.test(entry))) {
    if (locked[path]?.servedVersion !== undefined) { continue }
    const servedVersion = trusted ? configMapVersion(files[path]) : null
    if (servedVersion) {
      next = { ...(next ?? locked), [path]: { servedVersion } }
    } else if (!trusted && locked[path]?.[SERVED_VERSION_UNKNOWN] !== true) {
      next = { ...(next ?? locked), [path]: { [SERVED_VERSION_UNKNOWN]: true } }
    }
  }
  return next ?? locked
}

/** Why a controller whose published served version is unknown cannot be published — one diagnostic per document. */
export const servedVersionUnknownDiagnostics = (files: Readonly<Record<string, string>>, locked: LockedSnapshot | null | undefined): Diagnostic[] =>
  Object.keys(files).filter((path) => CONFIGMAP_PATH.test(path) && servedVersionUnknown(locked, path)).sort()
    .map((path) => diag('served.unknown', { path }))

export const servedVersionUnknownProblems = (files: Readonly<Record<string, string>>, locked: LockedSnapshot | null | undefined): string[] =>
  renderEnglishAll(servedVersionUnknownDiagnostics(files, locked))

const LOCKED_RESOURCE_FIELDS = IMMUTABLE_REST_DEF_FIELDS.filter((field) => field !== 'resourceGroup')

export const lockedSnapshot = (files: Readonly<Record<string, string>>): LockedSnapshot => {
  const snapshot: LockedSnapshot = {}
  for (const path of Object.keys(files).filter((entry) => CONFIGMAP_PATH.test(entry))) {
    const servedVersion = configMapVersion(files[path])
    if (servedVersion) { snapshot[path] = { servedVersion } }
  }
  for (const path of Object.keys(files).filter((entry) => RESTDEFINITION_PATH.test(entry))) {
    try {
      const spec = asRecord(asRecord(load(files[path]))?.spec)
      const resource = asRecord(spec?.resource) ?? {}
      snapshot[path] = {
        resourceGroup: spec?.resourceGroup,
        ...Object.fromEntries(LOCKED_RESOURCE_FIELDS.filter((field) => resource[field] !== undefined).map((field) => [field, resource[field]])),
      }
    } catch {
      // A file that does not read locks nothing it could be compared against.
    }
  }
  return snapshot
}

/** The published RestDefinition as immutableFieldDiff reads it, rebuilt from the snapshot. */
const publishedSkeleton = (locked: Record<string, unknown>): Record<string, unknown> => ({
  spec: {
    resource: Object.fromEntries(LOCKED_RESOURCE_FIELDS.filter((field) => locked[field] !== undefined).map((field) => [field, locked[field]])),
    resourceGroup: locked.resourceGroup,
  },
})

export const show = (value: unknown): string => (value === undefined ? 'unset' : JSON.stringify(value))

/** What a change to a locked field is refused with (the mockup's screen 11). */
export const lockedDiagnostic = (kind: string | null, field: string, before: unknown, after: unknown): Diagnostic =>
  diag('locked.field', { after: show(after), before: show(before), field, hasKind: kind ? 'yes' : 'no', kind: kind ?? '' })

export const lockedSentence = (kind: string | null, field: string, before: unknown, after: unknown): string =>
  renderEnglish(lockedDiagnostic(kind, field, before, after))

/** Each locked field a held RestDefinition changed since it was published, as diagnostics. */
export const lockedChangeDiagnosticsOf = (path: string, restDefinition: Record<string, unknown>, locked: LockedSnapshot | null | undefined): Diagnostic[] => {
  const baseline = locked?.[path]
  if (!baseline) { return [] }
  const published = publishedSkeleton(baseline)
  const held = asRecord(asRecord(restDefinition.spec)?.resource)?.kind
  let kind = typeof held === 'string' ? held : null
  if (typeof baseline.kind === 'string') { kind = baseline.kind }
  return immutableFieldDiff(published, restDefinition).map((change) => lockedDiagnostic(kind, change.field, change.before, change.after))
}

export const lockedChangesOf = (path: string, restDefinition: Record<string, unknown>, locked: LockedSnapshot | null | undefined): string[] =>
  renderEnglishAll(lockedChangeDiagnosticsOf(path, restDefinition, locked))

/** Every locked-field change the held draft carries, one diagnostic each. */
export const lockedChangeDiagnostics = (files: Readonly<Record<string, string>>, locked: LockedSnapshot | null | undefined): Diagnostic[] => {
  if (!locked) { return [] }
  return Object.keys(locked).flatMap((path) => {
    if (!Object.prototype.hasOwnProperty.call(files, path)) { return [] }
    if (CONFIGMAP_PATH.test(path)) {
      const before = locked[path].servedVersion
      const after = configMapVersion(files[path])
      return before !== undefined && after !== before
        ? [diag('locked.version', { after: show(after ?? undefined), before: show(before), path, restore: typeof before === 'string' ? before : JSON.stringify(before) })]
        : []
    }
    try {
      const restDefinition = asRecord(load(files[path]))
      return restDefinition ? lockedChangeDiagnosticsOf(path, restDefinition, locked) : []
    } catch {
      return []
    }
  })
}

export const lockedChanges = (files: Readonly<Record<string, string>>, locked: LockedSnapshot | null | undefined): string[] =>
  renderEnglishAll(lockedChangeDiagnostics(files, locked))
