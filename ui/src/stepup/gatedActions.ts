/**
 * The platform's list of GATED ACTIONS: the writes that need a stronger sign-in than the session has.
 *
 * The installer renders it as ConfigMap `krateo-system/krateo-gated-actions`, key `actions.json`:
 *
 *   [{ "capability": "identity-lifecycle.access-request.decide",
 *      "acr": "gold",
 *      "match": { "group": "identity.krateo.io", "resource": "accessrequests", "verbs": ["patch"] },
 *      "label": "Approving or rejecting an access request",
 *      "labelKey": "app.stepup.action.identity-lifecycle-access-request-decide" }]
 *
 *   - `label` is the action's name in one language; `labelKey` (optional) names its catalog message, so each person reads it in their
 *     language, and `label` is what shows where the catalog has no entry for the key.
 *
 *   - `group` is required; "" is the core group.
 *   - `verbs` are the apiserver verbs (create, update, patch, delete); the portal maps its HTTP method to one.
 *   - `apiVersions` are versions without the group; absent means every version.
 *   - `namespaces` absent means every namespace, and a cluster-scoped write too; present, only those.
 *
 * The list is read as the person (gatedActionsRead.ts). An entry that does not validate is dropped on its
 * own, so one bad entry cannot un-gate the rest. A list that is absent, unreadable or not an array gates
 * nothing: the portal then behaves as it did before this existed, and the cluster's own refusal (a 403 the
 * step-up flow also understands) remains the backstop.
 */

export interface GatedMatch {
  group: string
  resource: string
  /** Lower-cased verbs. */
  verbs: string[]
  /** Versions, or `['*']`. */
  apiVersions: string[]
  /** Absent: every namespace. */
  namespaces?: string[]
}

export interface GatedAction {
  capability: string
  acr: string
  match: GatedMatch
  label?: string
  /**
   * The catalog key for `label`, resolved like every other message key; `label` stays the fallback (a key the catalog does not have,
   * a list that names none). A `labelKey` that is not a non-empty string is ignored, never a reason to drop the entry: that would un-gate it.
   */
  labelKey?: string
}

/** A write the portal is about to send, in the terms the list matches on. */
export interface WriteTarget {
  /** The apiserver verb: create, update, patch or delete. */
  verb: string
  group: string
  version: string
  resource: string
  /** Absent for a cluster-scoped write. */
  namespace?: string
}

/** The apiserver verb a portal write's HTTP method means. Undefined for a read. */
export const verbOfMethod = (method: string): string | undefined => {
  switch (method.toUpperCase()) {
    case 'POST': return 'create'
    case 'PUT': return 'update'
    case 'PATCH': return 'patch'
    case 'DELETE': return 'delete'
    default: return undefined
  }
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

const stringList = (value: unknown): string[] | null =>
  (Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString) ? (value).map((item) => item.trim()) : null)

/** Why one entry was dropped, or the entry. */
const validateEntry = (raw: unknown): GatedAction | string => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) { return 'not an object' }
  const entry = raw as Record<string, unknown>
  if (!isNonEmptyString(entry.capability)) { return 'no capability' }
  // authn rejects an acr with whitespace (acr_values is space-separated), so an entry with one can never be satisfied.
  if (!isNonEmptyString(entry.acr) || /\s/.test(entry.acr)) { return 'no usable acr' }
  const { match } = entry
  if (typeof match !== 'object' || match === null || Array.isArray(match)) { return 'no match' }
  const spec = match as Record<string, unknown>
  // `group` is required precisely so an entry cannot gate "everything" by omission; "" is a real answer (core).
  if (typeof spec.group !== 'string') { return 'no match.group' }
  if (!isNonEmptyString(spec.resource)) { return 'no match.resource' }
  const verbs = stringList(spec.verbs)
  if (verbs === null) { return 'no match.verbs' }
  let apiVersions = ['*']
  if (spec.apiVersions !== undefined) {
    const list = stringList(spec.apiVersions)
    if (list === null) { return 'bad match.apiVersions' }
    apiVersions = list
  }
  let namespaces: string[] | undefined
  if (spec.namespaces !== undefined) {
    const list = stringList(spec.namespaces)
    if (list === null) { return 'bad match.namespaces' }
    namespaces = list
  }
  if (entry.label !== undefined && typeof entry.label !== 'string') { return 'bad label' }
  return {
    acr: entry.acr,
    capability: entry.capability,
    ...(isNonEmptyString(entry.label) ? { label: entry.label.trim() } : {}),
    ...(isNonEmptyString(entry.labelKey) ? { labelKey: entry.labelKey.trim() } : {}),
    match: { apiVersions, group: spec.group, namespaces, resource: spec.resource.trim(), verbs: verbs.map((verb) => verb.toLowerCase()) },
  }
}

/**
 * The valid entries of an `actions.json` text (or an already-parsed value). Anything that is not an array
 * yields none. `onDrop` hears why each dropped entry was dropped.
 */
export const parseGatedActions = (raw: unknown, onDrop?: (reason: string, index: number) => void): GatedAction[] => {
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(value)) { return [] }
  const kept: GatedAction[] = []
  value.forEach((item: unknown, index) => {
    const result = validateEntry(item)
    if (typeof result === 'string') {
      onDrop?.(result, index)
    } else {
      kept.push(result)
    }
  })
  return kept
}

/**
 * `match.resource: "*"` gates every resource of the group, and nothing else is a pattern: no prefix or glob,
 * `group` stays exact ("" is core), and `verbs` has no wildcard.
 *
 * SUBRESOURCES follow Kubernetes' own rule for the `resources` field of a ValidatingAdmissionPolicy rule
 * (and of an RBAC rule): "star means all resources, but not subresources; star-slash-star means all
 * resources and their subresources; `pods/` plus star all subresources of pods"
 * (https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/, `resources`; the
 * same text is on admissionregistration.k8s.io/v1 Rule). A target spells a subresource as `resource/sub`
 * (`pods/exec`), so `"*"` does NOT match it: gating one takes its own entry.
 */
const resourceMatches = (entryResource: string, targetResource: string): boolean =>
  entryResource === targetResource || (entryResource === '*' && !targetResource.includes('/'))

/**
 * The entry that gates this write, if any. An entry naming the resource exactly wins over a `"*"` one, wherever
 * each sits in the list: the specific entry carries the label and acr written for it, and a wildcard listed
 * earlier must not replace them. Among entries of the same kind the first wins, as before.
 */
export const matchGatedAction = (list: readonly GatedAction[], target: WriteTarget): GatedAction | undefined => {
  const gates = ({ match }: GatedAction): boolean =>
    match.group === target.group
    && resourceMatches(match.resource, target.resource)
    && match.verbs.includes(target.verb.toLowerCase())
    && (match.apiVersions.includes('*') || match.apiVersions.includes(target.version))
    && (match.namespaces === undefined || (target.namespace !== undefined && match.namespaces.includes(target.namespace)))
  const candidates = list.filter(gates)
  return candidates.find(({ match }) => match.resource !== '*') ?? candidates[0]
}
