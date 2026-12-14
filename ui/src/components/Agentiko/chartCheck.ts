/**
 * A CHECKED DRAFT, BY REFERENCE.
 *
 * A specialist's gate answers a passing check with a `checkId`: the hash of the draft it judged
 * (core-provider-agent's `validate_chart` for a chart, the builder gate's `validate_draft` for a page).
 * Agentiko hands that id to the preview (`previewBlueprint {check}`, `previewPage {check}`) instead of
 * retyping the draft, so the draft is written once, by the specialist. This module finds the call the id
 * names in the specialist's own stored session, read with the person's login, and returns what that call
 * sent: the exact draft the gate passed, not a copy of it. The session's event store is read, not its A2A
 * task history: the history rewrites an empty list in a call's arguments as `null`, so a page holding
 * `items: []` would no longer hash to its id.
 *
 * Nothing is taken on its word: the verdict must say ok, and the draft must hash to the id.
 */
import type { PortalActionProposal } from './actionBridge'
import { draftDisplayName } from './blueprintDraft'
import type { BlueprintDraftHeld } from './blueprintDraftStore'
import { draftCheckId, treeHash } from './checkId'
import { recordChartOutcome } from './composeRequest'
import { deriveSessionsBase } from './evidence'
import { pageDisplayName, pageDraftFiles } from './pageDraft'
import { parseProposedChart } from './proposedChart'
import { a2aAuthHeader } from './transport'
import type { AgentikoActionChip, AgentikoMessage, EvidenceEntry } from './types'

/** Sessions read per lookup, newest first: enough for every hand-off of a long chat, few enough to stay quick. */
export const MAX_CHECK_SESSIONS = 8

export const CHECK_ID = /^[0-9a-f]{16}$/

/** What a resolved check previews: the proposal fields that carry the checked draft. */
export type CheckedDraft = Pick<PortalActionProposal, 'rawTemplates' | 'widgets'>

export type CheckResult =
  | { draft: CheckedDraft; ok: true }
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

/** The objects a validate_draft call sent, in order. */
const objectsOf = (args: Record<string, unknown> | undefined): Record<string, unknown>[] | undefined => {
  const list = args?.files
  return Array.isArray(list) && list.length && list.every((entry) => asRecord(entry)) ? list as Record<string, unknown>[] : undefined
}

/** A preview verb that takes a `check`: the gate tool whose call holds the draft, and how that call's args
 *  become the preview's payload (with the id they hash to). */
interface CheckedVerb {
  noun: string
  payload: keyof CheckedDraft
  read: (args: Record<string, unknown> | undefined) => { draft: CheckedDraft; id: string } | undefined
  tool: string
}

export const CHECKED_VERBS: Readonly<Record<string, CheckedVerb>> = {
  previewBlueprint: {
    noun: 'chart',
    payload: 'rawTemplates',
    read: (args) => {
      const files = filesOf(args)
      return files && { draft: { rawTemplates: files }, id: treeHash(files) }
    },
    tool: 'validate_chart',
  },
  previewPage: {
    noun: 'page',
    payload: 'widgets',
    read: (args) => {
      const objects = objectsOf(args)
      return objects && { draft: { widgets: objects }, id: draftCheckId(objects) }
    },
    tool: 'validate_draft',
  },
}

/** The parts of a session's stored events: rows `{data}`, `data` an ADK event (JSON text or an object) whose
 *  `content` is spelled `Content` by older runtimes. */
const eventParts = (rows: readonly unknown[]): Record<string, unknown>[] => rows.flatMap((row) => {
  const data = asRecord(row)?.data
  let event: Record<string, unknown> | undefined
  try {
    event = asRecord(typeof data === 'string' ? JSON.parse(data) : data)
  } catch {
    return []
  }
  const parts = asRecord(event?.content ?? event?.Content)?.parts
  return Array.isArray(parts) ? parts.map(asRecord).filter(Boolean) as Record<string, unknown>[] : []
})

/** The draft of the passing check `check` among a session's stored events, or undefined. */
export const findCheckedDraft = (events: readonly unknown[], check: string, verb: CheckedVerb): CheckedDraft | undefined => {
  const calls = new Map<string, Record<string, unknown> | undefined>()
  const passed: string[] = []
  for (const part of eventParts(events)) {
    const call = asRecord(part.functionCall)
    if (call?.name === verb.tool && typeof call.id === 'string') {
      calls.set(call.id, asRecord(call.args))
      continue
    }
    const response = asRecord(part.functionResponse)
    if (response?.name === verb.tool && typeof response.id === 'string') {
      const verdict = parseVerdict(responseText(asRecord(response.response)))
      if (verdict?.ok === true && verdict.checkId === check) {
        passed.push(response.id)
      }
    }
  }
  for (const id of passed) {
    const read = verb.read(calls.get(id))
    if (read?.id === check) {
      return read.draft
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

const readEvents = async (url: string, headers: Record<string, string>): Promise<unknown[] | undefined> => {
  try {
    const response = await fetch(url, { headers })
    if (!response.ok) {
      return undefined
    }
    const events = asRecord(asRecord(await response.json())?.data)?.events
    return Array.isArray(events) ? events as unknown[] : []
  } catch {
    return undefined
  }
}

/** Read each session's stored events until one holds the passing check `check`. */
export const resolveCheck = async (
  check: string,
  verb: CheckedVerb,
  sessionIds: readonly string[],
  sessionsBase: string,
  headers: Record<string, string>,
): Promise<CheckResult> => {
  if (!CHECK_ID.test(check)) {
    return { ok: false, reason: `"${check}" is not a checkId: copy the 16 characters from the passing ${verb.tool} result` }
  }
  if (!sessionIds.length) {
    return { ok: false, reason: `no specialist hand-off in this chat holds the check ${check}: send the ${verb.noun} as ${verb.payload}` }
  }
  let unreadable = 0
  for (const id of sessionIds) {
    // eslint-disable-next-line no-await-in-loop -- newest first, and the first match ends the search.
    const events = await readEvents(`${sessionsBase}/${encodeURIComponent(id)}?order=asc`, headers)
    if (events === undefined) {
      unreadable += 1
      continue
    }
    const draft = findCheckedDraft(events, check, verb)
    if (draft) {
      return { draft, ok: true }
    }
  }
  const skipped = unreadable ? ` (${unreadable} of ${sessionIds.length} sessions could not be read)` : ''
  return { ok: false, reason: `no passing ${verb.tool} with checkId ${check} in this chat's specialist sessions${skipped}: copy the id exactly, or send the ${verb.noun} as ${verb.payload}` }
}

/** What a check is looked up with: the turn's hand-offs, the transcript before it, and the A2A endpoint the
 *  session store sits beside. Refusals are pushed onto `chips`. */
export interface CheckLookup {
  chips: AgentikoActionChip[]
  earlier: readonly AgentikoMessage[]
  endpoint: string | undefined
  turn: readonly EvidenceEntry[]
}

/** A preview that names a specialist's check instead of carrying the draft. */
export const namesCheck = (proposal: PortalActionProposal): boolean => Object.hasOwn(CHECKED_VERBS, proposal.verb) && proposal.check !== undefined

/** The page drafts a preview took from a check, so its fix turn hands the specialist those CRs back (usePreviewDataLoop). */
const checkedPages = new WeakSet<object>()
export const isCheckedPage = (widgets: object): boolean => checkedPages.has(widgets)

/**
 * The proposals to run, each `check` resolved to the draft that check judged (set as `rawTemplates` or
 * `widgets`, the check kept as its build). One that does not resolve is dropped: the person gets a chip, and
 * the model the reason, on the channel every refused draft verb uses.
 */
export const resolveCheckedPreviews = async (proposals: readonly PortalActionProposal[], lookup: CheckLookup): Promise<PortalActionProposal[]> => {
  const run: PortalActionProposal[] = []
  for (const proposal of proposals) {
    if (!namesCheck(proposal)) {
      run.push(proposal)
      continue
    }
    const verb = CHECKED_VERBS[proposal.verb]
    const check = String(proposal.check)
    const result = lookup.endpoint && lookup.endpoint !== 'echo'
      // eslint-disable-next-line no-await-in-loop -- a reply carries one preview; order is kept.
      ? await resolveCheck(check, verb, checkSessions(lookup.turn, lookup.earlier), deriveSessionsBase(lookup.endpoint), a2aAuthHeader())
      : { ok: false as const, reason: `no session store is configured to read the check from: send the ${verb.noun} as ${verb.payload}` }
    if (result.ok) {
      if (result.draft.widgets) {
        checkedPages.add(result.draft.widgets)
      }
      run.push({ ...proposal, check, ...result.draft })
    } else {
      lookup.chips.push({ label: `preview blocked — the checked ${verb.noun} could not be found`, readOnly: true, verb: proposal.verb })
      recordChartOutcome(`${proposal.verb} check ${check}`, result.reason)
    }
  }
  return run
}

/** The chat each agent build began in, by build. */
const buildThreads = new Map<string, string>()

/** The draft a preview proposes, as the store will hold it: its files, kind and display name. */
const proposedDraft = (proposal: PortalActionProposal): { files: Record<string, string>; kind: 'blueprint' | 'page'; name: string } | undefined => {
  if (proposal.verb === 'previewPage') {
    const files = pageDraftFiles(proposal.widgets ?? [])
    return files ? { files, kind: 'page', name: pageDisplayName(files) } : undefined
  }
  const tree = parseProposedChart(proposal.rawTemplates)
  return tree ? { files: tree, kind: 'blueprint', name: draftDisplayName(tree) } : undefined
}

/**
 * The build a chart or page Agentiko previews is held under, which names its own draft record. A revision of
 * the held draft, built earlier in the same chat, keeps that draft's build and so saves into its record.
 * Anything else is a new build: the gate's checkId, or the draft's own hash. So two requests for the same
 * chart or page, in two chats, are two records, and neither replaces the other.
 */
export const agentBuild = (proposal: PortalActionProposal, held: BlueprintDraftHeld | null, thread: string): string | undefined => {
  const proposed = proposedDraft(proposal)
  if (!proposed) {
    return undefined
  }
  const heldName = held && (held.kind === 'page' ? pageDisplayName(held.files) : draftDisplayName(held.files))
  const sameDraft = held?.kind === proposed.kind && heldName === proposed.name
  if (sameDraft && held.build && buildThreads.get(held.build) === thread) {
    return held.build
  }
  const build = typeof proposal.check === 'string' && CHECK_ID.test(proposal.check) ? proposal.check : treeHash(proposed.files)
  buildThreads.set(build, thread)
  return build
}
