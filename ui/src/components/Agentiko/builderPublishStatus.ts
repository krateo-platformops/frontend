/**
 * FE — post-publish status for the SCM-agnostic path, read in the order the platform does the work.
 *
 * A claim publish POSTs ONE BuilderPublish claim. The builder-publish composition then (1) renders,
 * (2) creates the destination Repository (github-provider-kog) and only once that Repository has a
 * `status.default_branch` does it (3) render one git-provider `LocalResource` per held file
 * (`<publishName>-000..NNN`, see helm/builder-publish/templates/localresources.yaml). Each
 * LocalResource clones the target repo and commits its file to the builder branch.
 *
 * Watching only step 3 made every earlier stage read as "not created yet": a render failure (Ready=False
 * with a message), a Repository still being created, a 403 and a 404 were one string, and the poll gave up
 * after 30 s. So the status is derived from the objects, in order, and every state names its own cause:
 *
 *   claim      404 → registering · 403 → can't see · Ready=False → the condition message · Ready → next
 *   repository (only while no file exists yet) creating · its error · ready/absent → next
 *   files      404 not rendered yet · 403 · no Synced yet · Synced=False (message) · Synced=True committed
 *
 * There is NO time-based cap. Watching ends when every file is terminal (committed or failed), the claim
 * is gone, or the tab goes away; a reload resumes it (builderPublishTracking). The poll cadence backs off
 * while nothing changes — cadence is not a cap.
 *
 * Reads use the SAME snowplow `/call` transport builderPublishGvr uses (per-user, RBAC-bounded). Read-only.
 */

import type { Config } from '../../context/ConfigContext'
import { t } from '../../i18n'
import { getAccessToken } from '../../utils/getAccessToken'

import { clearTracking, loadTracking, saveTracking, type TrackedPublish } from './builderPublishTracking'
import type { AgentikoMessage } from './types'

/** git-provider LocalResource GVR — STABLE (not composition-version-derived like the BuilderPublish claim). */
const LOCALRESOURCE_API_VERSION = 'git.krateo.io/v1alpha1'
const LOCALRESOURCE_RESOURCE = 'localresources'
/** The destination Repository the chart creates (repository.yaml): oasgen serves the dated GitHub API version. */
const REPOSITORY_API_VERSION = 'github.krateo.io/v2022-11-28'
const REPOSITORY_RESOURCE = 'repositories'
/** Fallbacks for a claim tracked without its GVR (e.g. an entry stored before the GVR was kept). */
const CLAIM_RESOURCE = 'builderpublishes'

/** One object's read, with the HTTP outcome kept — a 404, a 403 and a 5xx are NOT the same fact. */
export type ReadResult =
  | { kind: 'ok'; object: unknown }
  | { kind: 'not-found' }
  | { kind: 'forbidden' }
  | { kind: 'error'; status: number | null }

/** Per-file state. `ok`: true = committed, false = failed, null = not terminal yet. */
export type FileState = 'committed' | 'failed' | 'missing' | 'forbidden' | 'error' | 'unreconciled'

/** One held file's publish state. */
export interface LocalResourceStatus {
  /** The held file path this LocalResource carries — the human-facing label (the CR name is index-based). */
  path: string
  /** The deterministic LocalResource CR name (`<publishName>-NNN`). */
  name: string
  ok: boolean | null
  message: string
  /** Why it is in this state. Optional so a caller building a bare status keeps working; derived from `ok` then. */
  state?: FileState
}

/** The destination a publish targets — named in the status header. */
export interface PublishStatusTarget {
  owner: string
  repo: string
  branch: string
}

/** Deterministic LocalResource / Repository name part — mirrors `printf ... | trunc 63 | trimSuffix "-"`. */
const chartName = (raw: string): string => raw.slice(0, 63).replace(/-$/, '')

/** Deterministic LocalResource name for the i-th held file — mirrors `printf "%s-%03d" name i | trunc 63 | trimSuffix "-"`. */
export const localResourceName = (publishName: string, index: number): string =>
  chartName(`${publishName}-${String(index).padStart(3, '0')}`)

/** The change request the chart opens (pullrequest.yaml): `printf "%s-pr" name | trunc 63 | trimSuffix "-"`. */
export const pullRequestName = (publishName: string): string => chartName(`${publishName}-pr`)

/** The Repository the chart creates for a publish: `printf "%s-repo" name | trunc 63 | trimSuffix "-"`. */
export const repositoryName = (publishName: string): string => chartName(`${publishName}-repo`)

interface Condition { type?: unknown; status?: unknown; message?: unknown; reason?: unknown }

const conditionsOf = (obj: unknown): Condition[] => {
  const list = (obj as { status?: { conditions?: unknown } } | null)?.status?.conditions
  return Array.isArray(list) ? list as Condition[] : []
}

const textOf = (condition: Condition | undefined): string =>
  (typeof condition?.message === 'string' && condition.message) || (typeof condition?.reason === 'string' ? condition.reason : '')

/** GET one object by name over snowplow `/call`, keeping the HTTP outcome. No name or no namespace: nothing is asked, and it reads as not read. */
export const fetchObject = async (
  base: string,
  ref: { apiVersion: string; name: string; namespace: string; resource: string },
): Promise<ReadResult> => {
  if (!ref.name || !ref.namespace) { return { kind: 'error', status: null } }
  try {
    const url = new URL(`${base.replace(/\/+$/, '')}/call`)
    url.searchParams.set('resource', ref.resource)
    url.searchParams.set('apiVersion', ref.apiVersion)
    url.searchParams.set('name', ref.name)
    url.searchParams.set('namespace', ref.namespace)
    const headers: Record<string, string> = {}
    try {
      headers.Authorization = `Bearer ${getAccessToken()}`
    } catch {
      /* no token (e.g. tests) — send unauthenticated, the server decides */
    }
    const response = await fetch(url.toString(), { headers })
    if (response.status === 404) { return { kind: 'not-found' } }
    if (response.status === 401 || response.status === 403) { return { kind: 'forbidden' } }
    if (!response.ok) { return { kind: 'error', status: response.status } }
    const object: unknown = await response.json().catch(() => null)
    return object && typeof object === 'object' ? { kind: 'ok', object } : { kind: 'error', status: response.status }
  } catch {
    return { kind: 'error', status: null }
  }
}

/** Read a LocalResource's result into a per-file state. Pure (unit-tested). */
export const readLocalResource = (result: ReadResult): Pick<LocalResourceStatus, 'message' | 'ok' | 'state'> => {
  if (result.kind === 'not-found') { return { message: t('app.agentiko.publish-status.file.missing'), ok: null, state: 'missing' } }
  if (result.kind === 'forbidden') { return { message: t('app.agentiko.publish-status.file.forbidden'), ok: null, state: 'forbidden' } }
  if (result.kind === 'error') {
    return { message: t('app.agentiko.publish-status.file.error', { status: result.status ?? '—' }), ok: null, state: 'error' }
  }
  const synced = conditionsOf(result.object).find((entry) => entry.type === 'Synced')
  if (!synced) { return { message: t('app.agentiko.publish-status.not-reconciled'), ok: null, state: 'unreconciled' } }
  const message = textOf(synced)
  if (synced.status === 'True') { return { message: message || t('app.agentiko.publish-status.committed'), ok: true, state: 'committed' } }
  return { message: message || t('app.agentiko.publish-status.failed'), ok: false, state: 'failed' }
}

/** Read a LocalResource object (or nothing) as a condition — kept for callers holding a bare object. */
export const readLocalResourceCondition = (obj: unknown): { ok: boolean | null; message: string } => {
  const { message, ok } = readLocalResource(obj && typeof obj === 'object' ? { kind: 'ok', object: obj } : { kind: 'not-found' })
  return { message, ok }
}

/** The claim's state, from its read. */
export type ClaimState =
  | { kind: 'registering' }
  | { kind: 'gone' }
  | { kind: 'forbidden' }
  | { kind: 'unreadable'; status: number | null }
  | { kind: 'preparing' }
  | { kind: 'blocked'; message: string }
  | { kind: 'ready' }

/**
 * Read the BuilderPublish claim. `seen`: the claim was read at least once before — a 404 then means it was
 * removed, where a 404 right after the POST only means it is not visible yet. Pure (unit-tested).
 *
 * Ready=False/Creating is core-provider converging, not broken; any other Ready=False names a failure and its
 * message is carried verbatim. Ready Unknown (ZeroEvidence…) is still preparing. Only Ready or Synced True
 * moves on.
 */
export const readClaim = (result: ReadResult, seen: boolean): ClaimState => {
  if (result.kind === 'not-found') { return seen ? { kind: 'gone' } : { kind: 'registering' } }
  if (result.kind === 'forbidden') { return { kind: 'forbidden' } }
  if (result.kind === 'error') { return { kind: 'unreadable', status: result.status } }
  const conditions = conditionsOf(result.object)
  const ready = conditions.find((entry) => entry.type === 'Ready')
  const synced = conditions.find((entry) => entry.type === 'Synced')
  if (ready?.status === 'True' || synced?.status === 'True') { return { kind: 'ready' } }
  if (ready?.status === 'False' && ready.reason !== 'Creating') { return { kind: 'blocked', message: textOf(ready) } }
  if (synced?.status === 'False' && !ready) { return { kind: 'blocked', message: textOf(synced) } }
  return { kind: 'preparing' }
}

/** The destination Repository's state. */
export type RepositoryState =
  | { kind: 'absent' }
  | { kind: 'forbidden' }
  | { kind: 'unreadable' }
  | { kind: 'creating' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready' }

/**
 * Read the Repository the chart gates the files on: the gate opens on `status.default_branch`, so that is
 * what "ready" means here too. A False Ready/Synced condition with a message is the git host's own error.
 */
export const readRepository = (result: ReadResult): RepositoryState => {
  if (result.kind === 'not-found') { return { kind: 'absent' } }
  if (result.kind === 'forbidden') { return { kind: 'forbidden' } }
  if (result.kind === 'error') { return { kind: 'unreadable' } }
  const branch = (result.object as { status?: { default_branch?: unknown } }).status?.default_branch
  if (typeof branch === 'string' && branch) { return { kind: 'ready' } }
  const failing = conditionsOf(result.object).find((entry) => (entry.type === 'Ready' || entry.type === 'Synced') && entry.status === 'False' && textOf(entry))
  return failing ? { kind: 'failed', message: textOf(failing) } : { kind: 'creating' }
}

/** Everything one poll round learned. */
export interface PublishProgress {
  claim: ClaimState
  /** Read only while no file exists yet — the one case the Repository gate explains. */
  repository: RepositoryState | null
  files: LocalResourceStatus[]
}

const endpointOf = (config: Config | undefined): string | undefined => config?.api.SNOWPLOW_API_BASE_URL

/** Fetch the state of every LocalResource a publish rendered (one per held file, in order). */
export const fetchLocalResourceStatuses = async (
  config: Config | undefined,
  namespace: string,
  publishName: string,
  paths: string[],
): Promise<LocalResourceStatus[]> => {
  const base = endpointOf(config)
  if (!base) {
    return paths.map((path, index) => ({ message: t('app.agentiko.publish-status.no-endpoint'), name: localResourceName(publishName, index), ok: null, path, state: 'error' as const }))
  }
  return Promise.all(paths.map(async (path, index) => {
    const name = localResourceName(publishName, index)
    return { ...readLocalResource(await fetchObject(base, { apiVersion: LOCALRESOURCE_API_VERSION, name, namespace, resource: LOCALRESOURCE_RESOURCE })), name, path }
  }))
}

/** True once every LocalResource has resolved (committed or failed). */
export const allResolved = (statuses: LocalResourceStatus[]): boolean =>
  statuses.length > 0 && statuses.every((status) => status.ok !== null)

/** All-missing seed statuses for a publish — the rail's first render, before the first poll round. */
export const pendingStatuses = (publishName: string, paths: string[]): LocalResourceStatus[] =>
  paths.map((path, index) => ({ message: t('app.agentiko.publish-status.file.missing'), name: localResourceName(publishName, index), ok: null, path, state: 'missing' as const }))

/** One poll round: the claim first, the Repository only while no file exists yet, the files in parallel. */
export const readPublishProgress = async (config: Config | undefined, tracked: TrackedPublish): Promise<PublishProgress> => {
  const base = endpointOf(config)
  if (!base) {
    return { claim: { kind: 'unreadable', status: null }, files: await fetchLocalResourceStatuses(config, tracked.namespace, tracked.publishName, tracked.paths), repository: null }
  }
  const [claimRead, files] = await Promise.all([
    tracked.apiVersion
      ? fetchObject(base, { apiVersion: tracked.apiVersion, name: tracked.publishName, namespace: tracked.namespace, resource: tracked.resource || CLAIM_RESOURCE })
      : Promise.resolve<ReadResult>({ kind: 'error', status: null }),
    fetchLocalResourceStatuses(config, tracked.namespace, tracked.publishName, tracked.paths),
  ])
  const claim = tracked.apiVersion ? readClaim(claimRead, tracked.claimSeen === true) : { kind: 'preparing' as const }
  const noneExists = files.every((file) => file.state === 'missing')
  const repository = noneExists
    ? readRepository(await fetchObject(base, { apiVersion: REPOSITORY_API_VERSION, name: repositoryName(tracked.publishName), namespace: tracked.namespace, resource: REPOSITORY_RESOURCE }))
    : null
  return { claim, files, repository }
}

/** One row's status glyph — committed / failed / still waiting. */
const statusIcon = (ok: boolean | null): string => {
  if (ok === true) { return '✓' }
  if (ok === false) { return '✗' }
  return '…'
}

const quote = (message: string): string => (message ? `\n\n${message.split('\n').map((line) => `> ${line}`).join('\n')}` : '')

/** The per-file block: counts header + one line per held file. */
export const summarizePublishStatus = (statuses: LocalResourceStatus[], target: PublishStatusTarget): string => {
  const committed = statuses.filter((status) => status.ok === true).length
  const failed = statuses.filter((status) => status.ok === false).length
  const pending = statuses.filter((status) => status.ok === null).length
  const counts = [t('app.agentiko.publish-status.count-committed', { committed, total: statuses.length }), failed ? t('app.agentiko.publish-status.count-failed', { count: failed }) : '', pending ? t('app.agentiko.publish-status.count-pending', { count: pending }) : '']
    .filter(Boolean)
    .join(t('app.common.list.separator'))
  const head = t('app.agentiko.publish-status.head', { branch: target.branch, counts, repo: `${target.owner}/${target.repo}` })
  const lines = statuses.map((status) => `- ${statusIcon(status.ok)} \`${status.path}\` — ${status.message}`)
  return `${head}\n\n${lines.join('\n')}`
}

/**
 * The rail text for one round, derived from the objects: the FIRST blocking stage names itself, and
 * the per-file list follows once files exist. Pure (unit-tested).
 */
export const describePublish = (progress: PublishProgress, target: PublishStatusTarget): string => {
  const repo = `${target.owner}/${target.repo}`
  const { claim, files, repository } = progress
  const anyFile = files.some((file) => file.state !== 'missing' && file.state !== 'forbidden' && file.state !== 'error')
  const list = summarizePublishStatus(files, target)
  if (allResolved(files)) {
    return files.every((file) => file.ok === true)
      ? `${list}\n\n${t('app.agentiko.publish-status.done', { branch: target.branch, repo })}`
      : list
  }
  if (claim.kind === 'gone') { return t('app.agentiko.publish-status.claim.gone', { repo }) }
  if (!anyFile) {
    if (claim.kind === 'registering') { return t('app.agentiko.publish-status.claim.registering', { repo }) }
    if (claim.kind === 'forbidden') { return t('app.agentiko.publish-status.claim.forbidden', { repo }) }
    if (claim.kind === 'blocked') { return `${t('app.agentiko.publish-status.claim.blocked', { repo })}${quote(claim.message)}` }
    if (claim.kind === 'unreadable') { return t('app.agentiko.publish-status.claim.unreadable', { repo, status: claim.status ?? '—' }) }
    if (claim.kind === 'preparing') { return t('app.agentiko.publish-status.claim.preparing', { repo }) }
    if (repository?.kind === 'failed') { return `${t('app.agentiko.publish-status.repository.failed', { repo })}${quote(repository.message)}` }
    if (repository?.kind === 'creating') { return t('app.agentiko.publish-status.repository.creating', { repo }) }
    if (repository?.kind === 'forbidden') { return t('app.agentiko.publish-status.repository.forbidden', { repo }) }
  }
  // Files exist (or nothing earlier explains their absence): the list carries each file's own state, and a
  // claim problem that persists alongside them is said above it.
  const lead = claim.kind === 'blocked' ? `${t('app.agentiko.publish-status.claim.blocked', { repo })}${quote(claim.message)}\n\n` : ''
  return `${lead}${list}`
}

/** True when no further poll can change the picture. */
export const isTerminal = (progress: PublishProgress): boolean => allResolved(progress.files) || progress.claim.kind === 'gone'

/** A publish's per-file destination — everything the poll driver needs to address the objects. */
export interface PublishStatusClaim {
  namespace: string
  paths: string[]
  publishName: string
  target: PublishStatusTarget
  /** `group/version` of the BuilderPublish claim — what the claim read needs. */
  apiVersion?: string
  /** The claim's plural resource name. */
  resource?: string
  /** Set on a resumed publish: the claim was already read once. */
  claimSeen?: boolean
}

/** The conversation-store setter (same value-or-updater contract as React setState). */
type SetMessages = (updater: (prev: AgentikoMessage[]) => AgentikoMessage[]) => void

export interface TrackOptions {
  /** First poll interval. Backs off ×1.5 up to `maxDelayMs` while nothing changes; resets on a change. */
  delayMs?: number
  maxDelayMs?: number
  /** Stable message id (a resumed tracker reuses the id of its earlier message). */
  statusId?: string
  /** Every held file committed — the draft record's "awaiting merge". */
  onCommitted?: () => void
  /** Tracking already persisted (a resume) — do not write it again. */
  resumed?: boolean
}

const active = new Map<string, () => void>()

const sleep = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms) })

/**
 * Seed a rail status message and keep it current until the publish is terminal (every file committed or
 * failed, or the claim gone) or the returned `stop` is called. NO round limit and NO wall-clock limit.
 * Detached + read-only; never throws. Persisted to sessionStorage so a reload resumes it.
 */
export const trackPublishStatus = (
  config: Config | undefined,
  claim: PublishStatusClaim,
  setMessages: SetMessages,
  makeId: () => string,
  options: TrackOptions = {},
): (() => void) => {
  const { delayMs = 2500, maxDelayMs = 30_000 } = options
  const statusId = options.statusId ?? makeId()
  const existing = active.get(statusId)
  if (existing) { return existing }
  const tracked: TrackedPublish = { ...claim, claimSeen: claim.claimSeen === true, statusId }
  if (!options.resumed) { saveTracking(tracked) }
  const run = { stopped: false }
  const stop = (): void => {
    run.stopped = true
    active.delete(statusId)
  }
  active.set(statusId, stop)
  const render = (text: string, streaming: boolean): void => {
    setMessages((prev) => (prev.some((message) => message.id === statusId)
      ? prev.map((message) => (message.id === statusId ? { ...message, streaming, text } : message))
      : [...prev, { createdAt: Date.now(), id: statusId, role: 'assistant', streaming, text }]))
  }
  render(describePublish({ claim: { kind: 'registering' }, files: pendingStatuses(claim.publishName, claim.paths), repository: null }, claim.target), true)
  void (async () => {
    let delay = delayMs
    let lastText = ''
    while (!run.stopped) {
      // eslint-disable-next-line no-await-in-loop -- poll loop: rounds are sequential by nature
      const progress = await readPublishProgress(config, tracked)
      if (run.stopped) { return }
      if (!tracked.claimSeen && (progress.claim.kind === 'preparing' || progress.claim.kind === 'blocked' || progress.claim.kind === 'ready')) {
        tracked.claimSeen = true
        saveTracking(tracked)
      }
      const terminal = isTerminal(progress)
      const text = describePublish(progress, claim.target)
      const blocked = progress.claim.kind === 'blocked' || progress.repository?.kind === 'failed'
      render(text, !terminal && !blocked)
      if (terminal) {
        clearTracking(statusId)
        active.delete(statusId)
        if (allResolved(progress.files) && progress.files.every((file) => file.ok === true)) { options.onCommitted?.() }
        return
      }
      delay = text === lastText ? Math.min(Math.round(delay * 1.5), maxDelayMs) : delayMs
      lastText = text
      // eslint-disable-next-line no-await-in-loop -- poll loop
      await sleep(delay)
    }
  })()
  return stop
}

/**
 * RESUME on provider mount: re-start every publish the tab still had in flight (a reload dropped the closure,
 * not the publish). Idempotent — a tracker already running for an id is left alone.
 */
export const resumePublishTracking = (config: Config | undefined, setMessages: SetMessages, makeId: () => string, options: TrackOptions = {}): void => {
  loadTracking().forEach((entry) => {
    trackPublishStatus(config, entry, setMessages, makeId, { ...options, resumed: true, statusId: entry.statusId })
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// THE FOUR STAGES, derived from the objects alone.
//
// What the alert above the builder shows: claim, repository, files, change request, each with its own state and, when it
// is stuck, the platform's own reason. Nothing here is stored: a reload, or a new tab, reads the same objects and
// reaches the same picture. The only thing remembered anywhere is WHICH publish (its namespace and name).
// ---------------------------------------------------------------------------------------------------------------------

/** The change request's object, as the stages read it (more than `ChangeRequestState`: absent and unreadable differ). */
export type ChangeRequestRead = 'merged' | 'open' | 'closed' | 'absent' | 'forbidden' | 'unreadable'

export type StageName = 'claim' | 'repository' | 'files' | 'change-request'
export type StageStatus = 'wait' | 'process' | 'finish' | 'error'

export interface PublishStage {
  name: StageName
  status: StageStatus
  /** Already translated; absent when a stage has nothing to add to its title. */
  description?: string
  title: string
}

/** Everything one round of reads learned, for all four stages. */
export interface StageReads {
  claim: ClaimState
  repository: RepositoryState
  /** The LocalResources found, in order (probing stops at the first that is not there). */
  files: LocalResourceStatus[]
  changeRequest: ChangeRequestRead
  /** The provider handed back a link to the change request: where there is no object to read, that link is the proof it was opened. */
  hasLink: boolean
}

const PULL_REQUEST_API_VERSION = 'github.krateo.io/v2022-11-28'
const PULL_REQUEST_RESOURCE = 'pullrequests'

/** The change request's object read into what the stages need. Pure. */
export const readChangeRequest = (result: ReadResult): ChangeRequestRead => {
  if (result.kind === 'not-found') { return 'absent' }
  if (result.kind === 'forbidden') { return 'forbidden' }
  if (result.kind === 'error') { return 'unreadable' }
  const status = (result.object as { status?: { merged?: unknown; merged_at?: unknown; state?: unknown } } | null)?.status
  if (status?.merged === true || (typeof status?.merged_at === 'string' && status.merged_at !== '')) { return 'merged' }
  if (status?.state === 'closed') { return 'closed' }
  return 'open'
}

/** The held file's path, from the LocalResource's own spec: its directory (`toRepo.path`) and its file name. */
export const heldPathOf = (object: unknown): string => {
  const spec = (object as { spec?: { fromResource?: { fileName?: unknown }; toRepo?: { path?: unknown } } } | null)?.spec
  const file = typeof spec?.fromResource?.fileName === 'string' ? spec.fromResource.fileName : ''
  const dir = typeof spec?.toRepo?.path === 'string' ? spec.toRepo.path.replace(/^\/+|\/+$/g, '') : ''
  if (!file) { return '' }
  return dir ? `${dir}/${file}` : file
}

type StageKey = Parameters<typeof t>[0]
/** What a stage says while it waits on the platform, by what its object says. */
const CLAIM_WAITING: Record<ClaimState['kind'], StageKey> = {
  blocked: 'app.agentiko.publish-stages.claim.blocked',
  forbidden: 'app.agentiko.publish-stages.claim.forbidden',
  gone: 'app.agentiko.publish-stages.claim.gone',
  preparing: 'app.agentiko.publish-stages.claim.preparing',
  ready: 'app.agentiko.publish-stages.claim.done',
  registering: 'app.agentiko.publish-stages.claim.registering',
  unreadable: 'app.agentiko.publish-stages.claim.unreadable',
}
const REPOSITORY_WAITING: Partial<Record<RepositoryState['kind'], StageKey>> = {
  forbidden: 'app.agentiko.publish-stages.repository.forbidden',
  unreadable: 'app.agentiko.publish-stages.repository.unreadable',
}
const CHANGE_WAITING: Partial<Record<ChangeRequestRead, StageKey>> = {
  forbidden: 'app.agentiko.publish-stages.change-request.forbidden',
  unreadable: 'app.agentiko.publish-stages.change-request.unreadable',
}

const reason = (message: string): string => (message ? ` ${message}` : '')

/**
 * The four stages from what was read. Pure (unit-tested). A stage that comes after one that has not finished waits; a
 * stage with evidence of a LATER one (a file exists, so the repository was there) is finished even when its own object
 * cannot be read by this person. A blocked stage names the platform's own words.
 */
export const publishStages = (reads: StageReads): PublishStage[] => {
  const { changeRequest, claim, files, hasLink, repository } = reads
  const rendered = files.filter((file) => file.state !== 'missing' && file.state !== 'forbidden' && file.state !== 'error')
  const repositoryDone = repository.kind === 'ready' || rendered.length > 0
  const claimDone = claim.kind === 'ready' || repositoryDone || repository.kind === 'creating' || repository.kind === 'failed'

  let claimStage: PublishStage
  if (claim.kind === 'blocked') {
    claimStage = { description: claim.message || t('app.agentiko.publish-stages.claim.blocked'), name: 'claim', status: 'error', title: t('app.agentiko.publish-stages.claim') }
  } else if (claim.kind === 'gone' && !claimDone) {
    claimStage = { description: t('app.agentiko.publish-stages.claim.gone'), name: 'claim', status: 'error', title: t('app.agentiko.publish-stages.claim') }
  } else if (claimDone) {
    claimStage = { description: t('app.agentiko.publish-stages.claim.done'), name: 'claim', status: 'finish', title: t('app.agentiko.publish-stages.claim') }
  } else {
    const key = CLAIM_WAITING[claim.kind]
    claimStage = { description: t(key, { status: claim.kind === 'unreadable' ? claim.status ?? '—' : '' }), name: 'claim', status: 'process', title: t('app.agentiko.publish-stages.claim') }
  }

  let repositoryStage: PublishStage
  const repositoryTitle = t('app.agentiko.publish-stages.repository')
  if (!claimDone) {
    repositoryStage = { name: 'repository', status: 'wait', title: repositoryTitle }
  } else if (repositoryDone) {
    repositoryStage = { description: t('app.agentiko.publish-stages.repository.done'), name: 'repository', status: 'finish', title: repositoryTitle }
  } else if (repository.kind === 'failed') {
    repositoryStage = { description: `${t('app.agentiko.publish-stages.repository.failed')}${reason(repository.message)}`, name: 'repository', status: 'error', title: repositoryTitle }
  } else {
    repositoryStage = { description: t(REPOSITORY_WAITING[repository.kind] ?? 'app.agentiko.publish-stages.repository.creating'), name: 'repository', status: 'process', title: repositoryTitle }
  }

  const filesTitle = t('app.agentiko.publish-stages.files')
  const committed = files.filter((file) => file.ok === true).length
  const failed = files.filter((file) => file.ok === false)
  let filesStage: PublishStage
  if (!repositoryDone) {
    filesStage = { name: 'files', status: 'wait', title: filesTitle }
  } else if (failed.length > 0) {
    const [first] = failed
    filesStage = { description: `${t('app.agentiko.publish-stages.files.failed', { count: failed.length, path: first?.path ?? '' })}${reason(first?.message ?? '')}`, name: 'files', status: 'error', title: filesTitle }
  } else if (files.length > 0 && committed === files.length) {
    filesStage = { description: t('app.agentiko.publish-stages.files.done', { count: committed }), name: 'files', status: 'finish', title: filesTitle }
  } else if (rendered.length === 0) {
    filesStage = { description: t('app.agentiko.publish-stages.files.none'), name: 'files', status: 'process', title: filesTitle }
  } else {
    filesStage = { description: t('app.agentiko.publish-stages.files.progress', { committed, total: files.length }), name: 'files', status: 'process', title: filesTitle }
  }

  const changeTitle = t('app.agentiko.publish-stages.change-request')
  let changeStage: PublishStage
  if (filesStage.status !== 'finish') {
    changeStage = { name: 'change-request', status: 'wait', title: changeTitle }
  } else if (changeRequest === 'merged') {
    changeStage = { description: t('app.agentiko.publish-stages.change-request.merged'), name: 'change-request', status: 'finish', title: changeTitle }
  } else if (changeRequest === 'open') {
    changeStage = { description: t('app.agentiko.publish-stages.change-request.open'), name: 'change-request', status: 'finish', title: changeTitle }
  } else if (changeRequest === 'closed') {
    changeStage = { description: t('app.agentiko.publish-stages.change-request.closed'), name: 'change-request', status: 'error', title: changeTitle }
  } else if (changeRequest === 'absent' && hasLink) {
    changeStage = { description: t('app.agentiko.publish-stages.change-request.opened'), name: 'change-request', status: 'finish', title: changeTitle }
  } else {
    changeStage = { description: t(CHANGE_WAITING[changeRequest] ?? 'app.agentiko.publish-stages.change-request.opening'), name: 'change-request', status: 'process', title: changeTitle }
  }
  return [claimStage, repositoryStage, filesStage, changeStage]
}

/**
 * WHAT THE ALERT ABOVE THE STAGES SAYS AND HOW IT IS COLOURED, from the same reads as the stages (never its own opinion):
 *   unread    nothing could be read yet, or only unreadable: neutral, never green
 *   running   a stage is on (or waiting): information, naming the stage that is on
 *   stopped   a stage failed: error, naming it
 *   open      the change request is open: the one case that reads "Published"
 *   merged    the change request merged
 * Where the git host has no change request object, "open" needs the provider's link (`hasLink`): without one the last stage is still being opened.
 */
export type PublishVerdict =
  | { kind: 'unread' }
  | { kind: 'running'; stage: string }
  | { kind: 'stopped'; stage: string }
  | { kind: 'open' }
  | { kind: 'merged' }

export const publishVerdict = (reads: StageReads, stages: PublishStage[]): PublishVerdict => {
  const failed = stages.find((stage) => stage.status === 'error')
  if (failed) { return { kind: 'stopped', stage: failed.title } }
  const [, , , last] = stages
  if (last?.status === 'finish') { return reads.changeRequest === 'merged' ? { kind: 'merged' } : { kind: 'open' } }
  const unreadable = (kind: string): boolean => kind === 'unreadable' || kind === 'forbidden'
  if (unreadable(reads.claim.kind) && (unreadable(reads.repository.kind) || reads.repository.kind === 'absent') && reads.files.length === 0) { return { kind: 'unread' } }
  const on = stages.find((stage) => stage.status === 'process') ?? stages.find((stage) => stage.status !== 'finish')
  return on ? { kind: 'running', stage: on.title } : { kind: 'unread' }
}

/** True when no further read can change the picture: the change request is merged or closed, or a stage is stuck on a failure. */
export const stagesSettled = (stages: PublishStage[]): boolean =>
  stages.some((stage) => stage.status === 'error') || (stages[3]?.status === 'finish' && stages[3].description === t('app.agentiko.publish-stages.change-request.merged'))

/**
 * Read every object of a publish by name, with the caller's own rights: the claim, the repository, the files (probed
 * from `-000` until one is not there; the chart renders them all at once, so the first gap is the end) and the change
 * request. Read-only, never throws.
 */
export const readPublishStages = async (
  config: Config | undefined,
  publish: { namespace: string; publishName: string; claimApiVersion?: string; claimResource?: string; hasLink: boolean },
): Promise<StageReads> => {
  const base = endpointOf(config)
  if (!base) {
    return { changeRequest: 'unreadable', claim: { kind: 'unreadable', status: null }, files: [], hasLink: publish.hasLink, repository: { kind: 'unreadable' } }
  }
  const { namespace, publishName } = publish
  const [claimRead, repositoryRead, changeRead] = await Promise.all([
    publish.claimApiVersion
      ? fetchObject(base, { apiVersion: publish.claimApiVersion, name: publishName, namespace, resource: publish.claimResource || CLAIM_RESOURCE })
      : Promise.resolve<ReadResult>({ kind: 'error', status: null }),
    fetchObject(base, { apiVersion: REPOSITORY_API_VERSION, name: repositoryName(publishName), namespace, resource: REPOSITORY_RESOURCE }),
    fetchObject(base, { apiVersion: PULL_REQUEST_API_VERSION, name: pullRequestName(publishName), namespace, resource: PULL_REQUEST_RESOURCE }),
  ])
  const files: LocalResourceStatus[] = []
  for (let index = 0; ; index += 1) {
    const name = localResourceName(publishName, index)
    // eslint-disable-next-line no-await-in-loop -- probing stops at the first file that is not there
    const read = await fetchObject(base, { apiVersion: LOCALRESOURCE_API_VERSION, name, namespace, resource: LOCALRESOURCE_RESOURCE })
    if (read.kind !== 'ok') {
      break
    }
    files.push({ ...readLocalResource(read), name, path: heldPathOf(read.object) || name })
  }
  // A claim read that cannot be had (no GVR resolved) is not "preparing": the stages then lean on the later objects.
  const claim: ClaimState = publish.claimApiVersion ? readClaim(claimRead, true) : { kind: 'unreadable', status: null }
  return { changeRequest: readChangeRequest(changeRead), claim, files, hasLink: publish.hasLink, repository: readRepository(repositoryRead) }
}
