/**
 * What ONE file of a publish says, read from its LocalResource. The rule is the portal builders page's
 * (portal.builderPublishState there); publishStateCases.json is the table of cases both can run. No message is ever
 * matched: a message is shown, the decision is from status and reason.
 */
import { t } from '../../i18n'

/** One object's read, with the HTTP outcome kept — a 404, a 403 and a 5xx are NOT the same fact. */
export type ReadResult =
  | { kind: 'ok'; object: unknown }
  | { kind: 'not-found' }
  | { kind: 'forbidden' }
  | { kind: 'error'; status: number | null }

/** Per-file state. `ok`: true = published, false = failed, null = not terminal yet. */
export type FileState = 'committed' | 'failed' | 'refused' | 'writing' | 'missing' | 'forbidden' | 'error' | 'unreconciled'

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
  /** The provider's own message on a refused file, shortened for the "Details" line. Shown, never matched. */
  details?: string
}

export interface Condition { type?: unknown; status?: unknown; message?: unknown; reason?: unknown; observedGeneration?: unknown }

export const conditionsOf = (obj: unknown): Condition[] => {
  const list = (obj as { status?: { conditions?: unknown } } | null)?.status?.conditions
  return Array.isArray(list) ? list as Condition[] : []
}

export const textOf = (condition: Condition | undefined): string =>
  (typeof condition?.message === 'string' && condition.message) || (typeof condition?.reason === 'string' ? condition.reason : '')

const readyOf = (object: unknown): Condition | undefined => conditionsOf(object).find((entry) => entry.type === 'Ready')

/**
 * A file is PUBLISHED when its Ready condition is True and, only where the condition or the status says which generation it
 * observed, that is the object's current one. An earlier commit id or Synced=True prove nothing. The one place that knows the field names.
 */
export const isPublished = (object: unknown): boolean => {
  const ready = readyOf(object)
  if (ready?.status !== 'True') { return false }
  const { metadata, status } = object as { metadata?: { generation?: unknown }; status?: { observedGeneration?: unknown } }
  return [ready.observedGeneration, status?.observedGeneration]
    .every((observed) => observed === undefined || observed === null || observed === metadata?.generation)
}

/** The `Synced=False` reasons that say a file cannot go on. The provider has none today: every error is one retried reason. */
const BLOCKING_REASONS: readonly string[] = []

/** A provider message as the "Details" line shows it: first line, without the runtime's "<step> failed: " and any payload. */
const shortened = (message: string): string => {
  const said = (message.replace(/^(connect|observe|create|update|delete) failed: /, '').split('\n')[0] ?? '')
    .replace(/\s*[{<[].*$/, '')
    .replace(/[\s:;,.-]+$/, '')
  if (!said) { return '' }
  return `${said.length > 140 ? `${said.slice(0, 139)}…` : said}.`
}

/** Read a LocalResource's result into a per-file state. Pure (unit-tested). */
export const readLocalResource = (result: ReadResult, blockingReasons: readonly string[] = BLOCKING_REASONS): Pick<LocalResourceStatus, 'details' | 'message' | 'ok' | 'state'> => {
  if (result.kind === 'not-found') { return { message: t('app.agentiko.publish-status.file.missing'), ok: null, state: 'missing' } }
  if (result.kind === 'forbidden') { return { message: t('app.agentiko.publish-status.file.forbidden'), ok: null, state: 'forbidden' } }
  if (result.kind === 'error') {
    return { message: t('app.agentiko.publish-status.file.error', { status: result.status ?? '—' }), ok: null, state: 'error' }
  }
  const synced = conditionsOf(result.object).find((entry) => entry.type === 'Synced')
  if (isPublished(result.object)) {
    return { message: (synced?.status === 'True' && textOf(synced)) || t('app.agentiko.publish-status.committed'), ok: true, state: 'committed' }
  }
  if (synced?.status === 'False' && typeof synced.reason === 'string' && blockingReasons.includes(synced.reason)) {
    return { message: textOf(synced) || t('app.agentiko.publish-status.failed'), ok: false, state: 'failed' }
  }
  // Ready=True for an earlier generation: the change has not been looked at yet, so it is being written, not waiting.
  const behind = readyOf(result.object)?.status === 'True'
  if (!synced && !behind) { return { message: t('app.agentiko.publish-status.not-reconciled'), ok: null, state: 'unreconciled' } }
  if (behind || synced?.status !== 'False') { return { message: t('app.agentiko.publish-status.file.writing'), ok: null, state: 'writing' } }
  const details = shortened(typeof synced.message === 'string' ? synced.message : '')
  return { details, message: textOf(synced) || t('app.agentiko.publish-status.file.waiting'), ok: null, state: 'refused' }
}

/**
 * The file a publish is WAITING on, or null. It waits only when EVERY file that is not published is refused: a file that
 * lost the race for the branch is refused for a moment while the others are being written, and one not read is not known.
 */
export const waitingOn = (statuses: LocalResourceStatus[]): LocalResourceStatus | null => {
  const left = statuses.filter((status) => status.ok !== true)
  return left.length > 0 && left.every((status) => status.state === 'refused') ? left[0] ?? null : null
}
