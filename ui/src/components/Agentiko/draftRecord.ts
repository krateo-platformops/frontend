/**
 * DRAFT RECORDS — every held draft, stored where a dead tab cannot lose it. Pure.
 *
 * WHY. A held draft lived only in the tab: the blueprint builder's chart in memory, and a page's
 * live preview as sandbox CRs nobody owned, that a closed tab could neither clean up nor give back.
 * A draft record is ONE ConfigMap per user and draft in the preview sandbox, holding the whole held
 * tree. The record IS the draft; every preview artifact (a page's sandbox CRs, a chart's render
 * ConfigMap) is derived from it and rebuildable. See the plan: "Draft records — every preview is
 * stored, and restored when it is abandoned".
 *
 * THIS MODULE IS THE CONTRACT every other piece codes against — the autosave, Resume, the page
 * preview's owner-scoped names, and the portal's `my-drafts` RESTAction, whose jq must compute
 * `ownerOf` exactly as `draftOwner` does here (the sanitizer is written so both can).
 *
 * The record:
 *   name         draft-<kind>-<owner>-<slug>, a DNS-1123 name within 63 characters; <kind> is the
 *                Builder's spec.draftKind (page, blueprint, controller, …)
 *   labels       krateo.io/purpose=draft-record, krateo.io/draft-owner, krateo.io/draft-kind,
 *                krateo.io/draft-state, krateo.io/draft-previewed ("true"|"false")
 *   annotations  krateo.io/draft-name (the display name), krateo.io/draft-updated-at
 *   data         draft.json = DraftRecordBody (below)
 */
import { isDraftKind } from '../../builders/draftKinds'

import type { DraftKind } from './blueprintDraftStore'
import { treeHash } from './checkId'

export const DRAFT_RECORD_PURPOSE = 'draft-record'
export const DRAFT_RECORD_KEY = 'draft.json'
export const DRAFT_RECORD_VERSION = 1

export const LABEL_PURPOSE = 'krateo.io/purpose'
export const LABEL_OWNER = 'krateo.io/draft-owner'
export const LABEL_KIND = 'krateo.io/draft-kind'
export const LABEL_STATE = 'krateo.io/draft-state'
/** "true" when the tree is exactly the one the last Preview rendered — for listings, which cannot hash. */
export const LABEL_PREVIEWED = 'krateo.io/draft-previewed'
export const ANNOTATION_NAME = 'krateo.io/draft-name'
export const ANNOTATION_UPDATED = 'krateo.io/draft-updated-at'

/** The owner of a draft nobody can be matched to (drafts from before records existed). */
export const UNKNOWN_OWNER = 'unknown'

export type DraftState = 'open' | 'published'

export interface DraftRecordBody {
  version: typeof DRAFT_RECORD_VERSION
  kind: DraftKind
  /** The display name: a chart's Chart.yaml name, a page's slug. */
  name: string
  /** The whole held tree, `{path: content}` — exactly what the held-draft store holds. */
  files: Record<string, string>
  /** RFC 3339, set on every save. */
  updatedAt: string
  /** `treeHash` of the tree the last successful Preview rendered — Publish re-arms only on a match. */
  renderedHash?: string
  /** The Agentiko thread that produced it, when one did. */
  threadId?: string
  /** The agent build it is (BlueprintDraftHeld.build), when an agent built it: part of the record's name. */
  build?: string
  state: DraftState
  /**
   * Where it was published — and, for a draft kind whose plugin has one, the snapshot of what that
   * publish locked (publishedLocks.ts): opaque here, read back only by that kind's code.
   */
  publish?: {
    repo: string
    prUrl?: string
    /** `publishing` until the claim is Ready and every file is committed; `awaiting-merge` once they are. Absent on older records. */
    status?: 'publishing' | 'awaiting-merge'
    /** Which claim this publish wrote — what a reload needs to read its status again. */
    claim?: { apiVersion?: string; namespace: string; paths: string[]; publishName: string; resource?: string; target: { branch: string; owner: string; repo: string } }
    locked?: Record<string, Record<string, unknown>>
  }
  /** The record's own uid, on a record READ from the cluster. Never stored in it. */
  uid?: string
}

/**
 * The owner segment from a username: lower case, each run of anything but [a-z0-9-] one `-`, no
 * leading or trailing `-`, at most 40 characters; empty → `unknown`. The portal's jq computes the
 * same: `ascii_downcase | gsub("[^a-z0-9-]+"; "-") | gsub("^-+|-+$"; "") | .[0:40] | gsub("-+$"; "")`,
 * then `if . == "" then "unknown" else . end`.
 */
export const draftOwner = (username: string | undefined): string => {
  const cleaned = (username ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return cleaned || UNKNOWN_OWNER
}

const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'draft'

/** How much of a build id a record name carries: enough to tell one build from another. */
export const BUILD_SUFFIX_LENGTH = 8

/**
 * `draft-<kind>-<owner>-<slug>`, cut to 63 characters and never ending in `-`. An agent's build adds
 * `-<first 8 of its id>`, kept whole: the slug is what is cut to make room, so two builds of one chart
 * never share a record.
 */
export const draftRecordName = (kind: DraftKind, owner: string, name: string, build?: string): string => {
  const base = `draft-${kind}-${owner}-${slugOf(name)}`
  const suffix = build ? slugOf(build).slice(0, BUILD_SUFFIX_LENGTH) : ''
  if (!suffix) {
    return base.slice(0, 63).replace(/-+$/g, '')
  }
  return `${base.slice(0, 63 - suffix.length - 1).replace(/-+$/g, '')}-${suffix}`
}

export { treeHash }

/** The ConfigMap a record is stored as. */
export const draftRecordConfigMap = (
  namespace: string,
  owner: string,
  body: DraftRecordBody,
): Record<string, unknown> => ({
  apiVersion: 'v1',
  data: { [DRAFT_RECORD_KEY]: JSON.stringify({ ...body, uid: undefined }) },
  kind: 'ConfigMap',
  metadata: {
    annotations: { [ANNOTATION_NAME]: body.name, [ANNOTATION_UPDATED]: body.updatedAt },
    labels: {
      [LABEL_KIND]: body.kind,
      [LABEL_OWNER]: owner,
      [LABEL_PREVIEWED]: String(body.renderedHash !== undefined && body.renderedHash === treeHash(body.files)),
      [LABEL_PURPOSE]: DRAFT_RECORD_PURPOSE,
      [LABEL_STATE]: body.state,
    },
    name: draftRecordName(body.kind, owner, body.name, body.build),
    namespace,
  },
})

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The body out of a record ConfigMap, or null when it is not one this version can restore — never a
 * throw: a record someone hand-edited is content to report, not a crash.
 */
export const readDraftRecord = (configMap: unknown): DraftRecordBody | null => {
  if (!isRecord(configMap) || !isRecord(configMap.data)) { return null }
  const raw = configMap.data[DRAFT_RECORD_KEY]
  if (typeof raw !== 'string') { return null }
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(body) || body.version !== DRAFT_RECORD_VERSION) { return null }
  // Any kind a loaded Builder declares (page, blueprint, controller, …) — and only those: a record of
  // a kind nothing here could preview, publish or resume is not handed out as a draft.
  if (!isDraftKind(body.kind)) { return null }
  if (typeof body.name !== 'string' || !isRecord(body.files)) { return null }
  if (!Object.values(body.files).every((content) => typeof content === 'string')) { return null }
  if (body.state !== 'open' && body.state !== 'published') { return null }
  if (body.build !== undefined && typeof body.build !== 'string') { return null }
  const uid = isRecord(configMap.metadata) && typeof configMap.metadata.uid === 'string' ? configMap.metadata.uid : undefined
  return { ...(body as unknown as DraftRecordBody), uid }
}
