/**
 * A CHECKED CHART, BY REFERENCE.
 *
 * core-provider-agent's chart gate answers a passing `validate_chart` with a `checkId`: the treeHash of
 * the files it judged. Agentiko hands that id to previewBlueprint (`{check}`) instead of retyping the
 * chart, so the chart is written once, by the specialist. This module finds the call the id names in
 * the specialist's own stored session, read with the person's login, and returns the files that call
 * sent: the exact tree the gate passed, not a copy of it.
 *
 * Nothing is taken on its word: the verdict must say ok, and the files must hash to the id.
 */
import type { PortalActionProposal } from './actionBridge'
import { readPartMetadata } from './approval'
import { draftDisplayName } from './blueprintDraft'
import type { BlueprintDraftHeld } from './blueprintDraftStore'
import { recordChartOutcome } from './composeRequest'
import { treeHash } from './draftRecord'
import { deriveSessionsBase } from './evidence'
import { parseProposedChart } from './proposedChart'
import { a2aAuthHeader } from './transport'
import type { AgentikoActionChip, AgentikoMessage, EvidenceEntry } from './types'

/** The gate tool whose calls carry the files. */
export const CHECK_TOOL = 'validate_chart'

/** Sessions read per lookup, newest first: enough for every hand-off of a long chat, few enough to stay quick. */
export const MAX_CHECK_SESSIONS = 8

export const CHECK_ID = /^[0-9a-f]{16}$/

export type ChartCheckResult =
  | { files: Record<string, string>; ok: true }
  | { ok: false; reason: string }

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined)

const contentText = (content: unknown): string | undefined => {
  if (!Array.isArray(content)) {
    return undefined
  }
  const text = content.map((item) => asRecord(item)?.text).find((value) => typeof value === 'string')
  return typeof text === 'string' ? text : undefined
}

/** The verdict text of a stored function_response: MCP structured content (`{result}`, FastMCP's wrapper
 *  for a string return), a bare string, or MCP text content. */
const responseText = (response: Record<string, unknown> | undefined): string | undefined => {
  if (!response) {
    return undefined
  }
  for (const candidate of [response.output, response.result]) {
    if (typeof candidate === 'string') {
      return candidate
    }
    const record = asRecord(candidate)
    if (typeof record?.result === 'string') {
      return record.result
    }
    const text = contentText(record?.content)
    if (text !== undefined) {
      return text
    }
  }
  return contentText(response.content)
}

const parseVerdict = (text: string | undefined): Record<string, unknown> | undefined => {
  if (text === undefined) {
    return undefined
  }
  try {
    return asRecord(JSON.parse(text))
  } catch {
    return undefined
  }
}

/** The tree a validate_chart call sent, path → content; a later duplicate path wins, as in the gate. */
const filesOf = (args: Record<string, unknown> | undefined): Record<string, string> | undefined => {
  const list = args?.files
  if (!Array.isArray(list)) {
    return undefined
  }
  const files: Record<string, string> = {}
  for (const entry of list) {
    const file = asRecord(entry)
    if (typeof file?.path !== 'string' || typeof file.content !== 'string') {
      return undefined
    }
    files[file.path] = file.content
  }
  return files
}

/** The files of the passing check `check` among a session's stored tasks, or undefined. */
const partsOf = (tasks: readonly unknown[]): unknown[] => {
  const messages = tasks.flatMap((task) => {
    const history = asRecord(task)?.history
    return Array.isArray(history) ? history as unknown[] : []
  })
  return messages.flatMap((message) => {
    const parts = asRecord(message)?.parts
    return Array.isArray(parts) ? parts as unknown[] : []
  })
}

export const findCheckedChart = (tasks: readonly unknown[], check: string): Record<string, string> | undefined => {
  const calls = new Map<string, Record<string, unknown> | undefined>()
  const passed: string[] = []
  for (const part of partsOf(tasks)) {
    const record = asRecord(part)
    const data = asRecord(record?.data)
    if (data?.name !== CHECK_TOOL || typeof data.id !== 'string') {
      continue
    }
    const type = readPartMetadata(asRecord(record?.metadata), 'type')
    if (type === 'function_call') {
      calls.set(data.id, asRecord(data.args))
    } else if (type === 'function_response') {
      const verdict = parseVerdict(responseText(asRecord(data.response)))
      if (verdict?.ok === true && verdict.checkId === check) {
        passed.push(data.id)
      }
    }
  }
  for (const id of passed) {
    const files = filesOf(calls.get(id))
    if (files && treeHash(files) === check) {
      return files
    }
  }
  return undefined
}

/**
 * The specialist sessions a check can be in, newest first: this turn's hand-offs, then earlier turns'.
 * A chart checked three turns ago is still previewable by its id.
 */
export const checkSessions = (turn: readonly EvidenceEntry[], earlier: readonly AgentikoMessage[]): string[] => {
  const ids: string[] = []
  const add = (entries: readonly EvidenceEntry[] | undefined) => {
    for (const entry of [...(entries ?? [])].reverse()) {
      if (entry.agent && entry.sessionId && !ids.includes(entry.sessionId)) {
        ids.push(entry.sessionId)
      }
    }
  }
  add(turn)
  for (const message of [...earlier].reverse()) {
    add(message.evidence)
  }
  return ids.slice(0, MAX_CHECK_SESSIONS)
}

const readTasks = async (url: string, headers: Record<string, string>): Promise<unknown[] | undefined> => {
  try {
    const response = await fetch(url, { headers })
    if (!response.ok) {
      return undefined
    }
    const body = asRecord(await response.json())
    return Array.isArray(body?.data) ? body.data as unknown[] : []
  } catch {
    return undefined
  }
}

/** Read each session's stored tasks until one holds the passing check `check`. */
export const resolveChartCheck = async (
  check: string,
  sessionIds: readonly string[],
  sessionsBase: string,
  headers: Record<string, string>,
): Promise<ChartCheckResult> => {
  if (!CHECK_ID.test(check)) {
    return { ok: false, reason: `"${check}" is not a checkId: copy the 16 characters from the passing validate_chart result` }
  }
  if (!sessionIds.length) {
    return { ok: false, reason: `no specialist hand-off in this chat holds the check ${check}: send the chart as rawTemplates` }
  }
  let unreadable = 0
  for (const id of sessionIds) {
    // eslint-disable-next-line no-await-in-loop -- newest first, and the first match ends the search.
    const tasks = await readTasks(`${sessionsBase}/${encodeURIComponent(id)}/tasks`, headers)
    if (tasks === undefined) {
      unreadable += 1
      continue
    }
    const files = findCheckedChart(tasks, check)
    if (files) {
      return { files, ok: true }
    }
  }
  const skipped = unreadable ? ` (${unreadable} of ${sessionIds.length} sessions could not be read)` : ''
  return { ok: false, reason: `no passing validate_chart with checkId ${check} in this chat's specialist sessions${skipped}: copy the id exactly, or send the chart as rawTemplates` }
}

/** What a check is looked up with: the turn's hand-offs, the transcript before it, and the A2A endpoint the
 *  session store sits beside. Refusals are pushed onto `chips`. */
export interface CheckLookup {
  chips: AgentikoActionChip[]
  earlier: readonly AgentikoMessage[]
  endpoint: string | undefined
  turn: readonly EvidenceEntry[]
}

/** A previewBlueprint that names a specialist's check instead of carrying the chart. */
export const namesCheck = (proposal: PortalActionProposal): boolean => proposal.verb === 'previewBlueprint' && proposal.check !== undefined

/**
 * The proposals to run, each previewBlueprint `check` resolved to the files that check judged (set as
 * `rawTemplates`, the check kept as its build). One that does not resolve is dropped: the person gets a
 * chip, and the model the reason, on the channel every refused chart verb uses.
 */
export const resolveCheckedPreviews = async (proposals: readonly PortalActionProposal[], lookup: CheckLookup): Promise<PortalActionProposal[]> => {
  const run: PortalActionProposal[] = []
  for (const proposal of proposals) {
    if (!namesCheck(proposal)) {
      run.push(proposal)
      continue
    }
    const check = String(proposal.check)
    const result = lookup.endpoint && lookup.endpoint !== 'echo'
      // eslint-disable-next-line no-await-in-loop -- a reply carries one preview; order is kept.
      ? await resolveChartCheck(check, checkSessions(lookup.turn, lookup.earlier), deriveSessionsBase(lookup.endpoint), a2aAuthHeader())
      : { ok: false as const, reason: 'no session store is configured to read the check from: send the chart as rawTemplates' }
    if (result.ok) {
      run.push({ ...proposal, check, rawTemplates: result.files })
    } else {
      lookup.chips.push({ label: 'preview blocked — the checked chart could not be found', readOnly: true, verb: 'previewBlueprint' })
      recordChartOutcome(`previewBlueprint check ${check}`, result.reason)
    }
  }
  return run
}

/** The chat each agent build began in, by build. */
const buildThreads = new Map<string, string>()

/**
 * The build a chart Agentiko previews is held under, which names its own draft record. A revision of the
 * held chart, built earlier in the same chat, keeps that chart's build and so saves into its record. Anything
 * else is a new build: the gate's checkId, or the tree's own hash. So two requests for the same chart, in two
 * chats, are two records, and neither replaces the other.
 */
export const agentBuild = (proposal: PortalActionProposal, held: BlueprintDraftHeld | null, thread: string): string | undefined => {
  const tree = parseProposedChart(proposal.rawTemplates)
  if (!tree) {
    return undefined
  }
  const sameChart = held?.kind === 'blueprint' && draftDisplayName(held.files) === draftDisplayName(tree)
  if (sameChart && held.build && buildThreads.get(held.build) === thread) {
    return held.build
  }
  const build = typeof proposal.check === 'string' && CHECK_ID.test(proposal.check) ? proposal.check : treeHash(tree)
  buildThreads.set(build, thread)
  return build
}
