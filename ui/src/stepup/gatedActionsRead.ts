/**
 * Reads the platform's gated-actions list through snowplow `/call`, AS THE PERSON (their own bearer), once
 * per session per path. The same conventions as `hooks/snowplowCapabilities.ts`, whose cache shape this copies:
 *
 *   - a definitive answer is cached (a list, or a 404: the platform has none);
 *   - an indefinite one (a 5xx, a network error, a timeout) is not, so a later write asks again;
 *   - EVERY failure reads as "nothing is gated" for the caller that asked, and is logged ONCE per path, so a
 *     person who cannot read the ConfigMap (a 403) gets today's behaviour instead of a blocked portal.
 */
import { fetchWithTimeout } from '../hooks/actionFetch'

import { type GatedAction, parseGatedActions } from './gatedActions'
import { type GatedLabel, parseGatedLabels } from './gatedLabel'

/** The ConfigMap's key holding the JSON list. */
export const GATED_ACTIONS_KEY = 'actions.json'

/** The ConfigMap's key holding the names of capabilities, for the window's subject after a refusal. */
export const GATED_LABELS_KEY = 'labels.json'

/** The default `/call` path of the list (`krateo-system/krateo-gated-actions`). Config `api.STEP_UP_GATED_ACTIONS` overrides it. */
export const DEFAULT_GATED_ACTIONS_PATH
  = '/call?resource=configmaps&apiVersion=v1&name=krateo-gated-actions&namespace=krateo-system'

/** Bounds how long the first write of a session can wait on the list (later ones hit the cache). */
export const GATED_ACTIONS_TIMEOUT_MS = 5000

/** The two keys of the ConfigMap: the gated actions, and the names the window uses for a capability the list does not carry. */
interface Lists { actions: GatedAction[]; labels: GatedLabel[] }
const NONE: Lists = { actions: [], labels: [] }

const cache = new Map<string, Promise<Lists>>()
const logged = new Set<string>()

/** Thrown inside the read for an answer that must not be cached; never escapes the module. */
class IndefiniteAnswer extends Error {}

const logOnce = (key: string, message: string, detail?: unknown): void => {
  if (logged.has(key)) { return }
  logged.add(key)
  console.warn(`[step-up] ${message}`, detail ?? '')
}

const actionsOf = (url: string, text: unknown): GatedAction[] => {
  if (typeof text !== 'string') {
    logOnce(`${url}#nokey`, `the gated-actions ConfigMap has no ${GATED_ACTIONS_KEY}: nothing is gated by the portal`)
    return []
  }
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch {
    logOnce(`${url}#malformed`, `${GATED_ACTIONS_KEY} is not JSON: nothing is gated by the portal`)
    return []
  }
  if (!Array.isArray(parsed)) {
    logOnce(`${url}#notlist`, `${GATED_ACTIONS_KEY} is not an array: nothing is gated by the portal`)
    return []
  }
  return parseGatedActions(parsed, (reason, index) => {
    logOnce(`${url}#drop${index}`, `gated action #${index} ignored (${reason})`)
  })
}

/** The names list. It only names: a missing, broken or odd key is no names, and never changes what is gated. */
const labelsOf = (url: string, text: unknown): GatedLabel[] => {
  if (typeof text !== 'string') { return [] }
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch {
    logOnce(`${url}#labels-malformed`, `${GATED_LABELS_KEY} is not JSON: the window says "this action"`)
    return []
  }
  return Array.isArray(parsed) ? parseGatedLabels(parsed) : []
}

const read = async (url: string, getAccessToken: () => string): Promise<Lists> => {
  const res = await fetchWithTimeout(url, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${getAccessToken()}` },
    method: 'GET',
  }, GATED_ACTIONS_TIMEOUT_MS)
  if (res.status === 404) {
    logOnce(`${url}#absent`, 'no gated-actions list on this platform: nothing is gated by the portal')
    return NONE
  }
  if (res.status === 403 || res.status === 401) {
    // Definitive for this person: they may not read it. The cluster's own refusal still covers a gated write.
    logOnce(`${url}#denied`, `the gated-actions list is not readable by this person (HTTP ${res.status}): nothing is gated by the portal`)
    return NONE
  }
  if (res.status !== 200) { throw new IndefiniteAnswer(`HTTP ${res.status}`) }
  const body = await res.json().catch(() => null) as { data?: Record<string, unknown> } | null
  return { actions: actionsOf(url, body?.data?.[GATED_ACTIONS_KEY]), labels: labelsOf(url, body?.data?.[GATED_LABELS_KEY]) }
}

const lists = (apiBaseUrl: string, path: string, getAccessToken: () => string): Promise<Lists> => {
  if (path === '') { return Promise.resolve(NONE) }
  const url = `${apiBaseUrl}${path}`
  const cached = cache.get(url)
  if (cached) { return cached }
  const pending = read(url, getAccessToken).catch((error: unknown) => {
    cache.delete(url)
    logOnce(`${url}#unreadable`, 'the gated-actions list could not be read: nothing is gated by the portal for now', error)
    return NONE
  })
  cache.set(url, pending)
  return pending
}

/** The list. Never rejects: anything but a definitive answer resolves to no entries. */
export const readGatedActions = async (apiBaseUrl: string, path: string, getAccessToken: () => string): Promise<GatedAction[]> =>
  (await lists(apiBaseUrl, path, getAccessToken)).actions

/** The names list, from the same read as the gated actions. Never rejects; it names, and gates nothing. */
export const readGatedLabels = async (apiBaseUrl: string, path: string, getAccessToken: () => string): Promise<GatedLabel[]> =>
  (await lists(apiBaseUrl, path, getAccessToken)).labels

/** Tests only: forget every cached answer and every logged line. */
export const resetGatedActionsCache = (): void => {
  cache.clear()
  logged.clear()
}
