/**
 * THE OUTCOME OF A `navigate`, SAID TO THE PERSON AND TO THE MODEL.
 *
 * Observed: the agent said it had opened a builder and the builder did not open. The tool result the
 * model gets for `navigate` is a blind acknowledgement (the MCP server cannot know the portal's route
 * table), the reply is written before the portal runs anything (proposals run in `finalize`, after the
 * stream), and a navigate can end three ways the reader never saw: refused (no such route — or a
 * builder route whose Builder CRs have not been read yet), dropped (the one-action cap kept another
 * proposal), or run. This file makes every one of them an outcome, with one sentence in the rail and
 * one note on the next turn's envelope (the `composeRefusals` channel — a chip never leaves the browser).
 *
 * A BUILDER ROUTE IS NOT A STATIC ROUTE. /portal-builder/compose and its siblings are mounted only
 * after the Builder CRs are read from the cluster (builders/clusterBuilders.ts), so a navigate that
 * arrives while that read is in flight is not "unknown" yet. It waits for the read to answer — an event
 * (the registry's own subscription), not a timer — and is then run or refused on the settled table.
 *
 * Pure of React; the bridge hands it the live patterns and the registry's status.
 */
import { matchPath } from 'react-router'

import { builderRegistry, type BuildersStatus } from '../../builders/builderRegistry'
import { builderLabel } from '../../builders/builderText'
import type { AppRoute } from '../../context/RoutesContext'
import { t } from '../../i18n'

import type { PortalActionProposal } from './actionBridge'
import { recordNavigateNote } from './composeRequest'
import type { AgentikoActionChip } from './types'

/** How a route stands against the portal's route table once it has settled. */
export type RouteVerdict = 'known' | 'unknown' | 'builders-failed' | 'builders-not-read'

export interface RouteSettleDeps {
  /** The route patterns of the table AS IT IS NOW (a ref's value, not a render's closure). */
  patterns: () => string[]
  /** True for an address under a builder's prefix — the only routes that mount after the Builder CRs load. */
  isBuilderPath: (pathname: string) => boolean
  status: () => BuildersStatus
  /** Hear the registry change; returns the unsubscribe. */
  subscribe: (listener: () => void) => () => void
  /** Let React commit what the registry's answer scheduled (the routes mount in an effect). */
  yieldToRender: () => Promise<void>
}

const matches = (route: string, patterns: string[]): boolean => {
  const [pathname] = route.split(/[?#]/)
  // An empty table is the shell before any route registered: never block ALL navigation (as isKnownRoute).
  return patterns.length === 0 || patterns.some((pattern) => matchPath(pattern, pathname) !== null)
}

/** Resolves on the next change of the registry. */
const nextChange = (deps: RouteSettleDeps): Promise<void> => new Promise((resolve) => {
  const stop = deps.subscribe(() => {
    stop()
    resolve()
  })
})

/**
 * Whether `route` is a page of this portal — waiting, for a builder route, until the Builders have been read.
 * An unknown address that is not a builder's is answered at once: nothing later can mount it that this
 * portal can observe.
 */
export const settleRoute = async (route: string, deps: RouteSettleDeps): Promise<RouteVerdict> => {
  if (matches(route, deps.patterns())) { return 'known' }
  const [pathname] = route.split(/[?#]/)
  if (!deps.isBuilderPath(pathname)) { return 'unknown' }
  while (deps.status().state === 'loading') {
    // eslint-disable-next-line no-await-in-loop -- one event per turn of the loop; the read ends in loaded or failed.
    await nextChange(deps)
  }
  const { state } = deps.status()
  if (state === 'idle') { return 'builders-not-read' }
  if (state === 'failed') { return 'builders-failed' }
  // The answer is in; the routes it mounts arrive in the commit it scheduled.
  await deps.yieldToRender()
  return matches(route, deps.patterns()) ? 'known' : 'unknown'
}

/** The sentence under a refusal, for the person. */
const reasonText = (verdict: Exclude<RouteVerdict, 'known'>): string => {
  if (verdict === 'builders-failed') { return t('app.agentiko.navigate.reason.builders-failed') }
  if (verdict === 'builders-not-read') { return t('app.agentiko.navigate.reason.builders-not-read') }
  return t('app.agentiko.navigate.reason.unknown')
}

/** The same, for the model — a plain statement of what it should not repeat or claim. */
const modelReason = (verdict: Exclude<RouteVerdict, 'known'>): string => {
  if (verdict === 'builders-failed') { return 'the builders could not be read from the cluster, so their pages are not mounted' }
  if (verdict === 'builders-not-read') { return 'the builders have not been read yet, so their pages are not mounted' }
  return 'this portal has no page at that route; it did NOT open — do not tell the person it did'
}

const pageOf = (route: string): string => route.split(/[?#]/)[0]

/** The portal's navigation routes, as the bridge last saw them (set from the route context; read here so no caller threads it). */
let menuRoutes: readonly AppRoute[] = []
export const setNavigateMenuRoutes = (routes: readonly AppRoute[]): void => { menuRoutes = routes }

/**
 * The human title of a page, when the portal knows it: the navigation's label for that route, else the
 * Builder CR's label. Null for a route it does not know — the caller then shows the path, as code.
 */
export const pageTitleOf = (route: string): string | null => {
  const path = pageOf(route)
  const nav = menuRoutes.find((entry) => entry.title && matchPath(entry.path, path) !== null)
  const spec = builderRegistry.get({ route: path })?.spec
  return nav?.title ?? (spec ? builderLabel(spec) : null)
}

/** How a page is named in a sentence: its title, or the path in backticks (the rail draws those as code). */
const nameOf = (route: string): string => pageTitleOf(route) ?? `\`${pageOf(route)}\``

/** The refusal chip: names the page and why. Not `refused()` — that chip's sentence is fixed English. */
export const navigateRefusedChip = (route: string, verdict: Exclude<RouteVerdict, 'known'>): AgentikoActionChip => {
  const reason = reasonText(verdict)
  recordNavigateNote(`navigate to ${route}`, modelReason(verdict))
  return {
    label: t('app.agentiko.navigate.refused', { page: nameOf(route), reason }),
    readOnly: true,
    reason,
    refused: true,
    verb: 'navigate',
  }
}

/** A navigate that ran: any standing note for the same page is stale. */
export const noteNavigateRan = (route: string): void => { recordNavigateNote(`navigate to ${route}`, null) }

/**
 * The navigate proposals the one-action rule kept out, as chips: never silent. A navigate that arrived
 * with authoring verbs or another page-moving action did not run, and the person gets one click to run
 * it — we do not run it unasked, because moving the page away from a draft the reply is editing, or
 * flashing page A then B, is the harm that rule exists to prevent. Duplicates (a tool call repeated as
 * a fence) and a navigate to the page that did open are not "dropped" in any sense a person cares about.
 */
export const droppedNavigateChips = (
  proposals: readonly PortalActionProposal[],
  toRun: readonly PortalActionProposal[],
): AgentikoActionChip[] => {
  const ranRoutes = new Set(toRun.filter((run) => run.verb === 'navigate').map((run) => pageOf(run.route ?? '')))
  const seen = new Set<string>()
  const chips: AgentikoActionChip[] = []
  for (const proposal of proposals) {
    if (proposal.verb !== 'navigate' || toRun.includes(proposal) || typeof proposal.route !== 'string' || !proposal.route) { continue }
    const page = pageOf(proposal.route)
    if (ranRoutes.has(page) || seen.has(page)) { continue }
    seen.add(page)
    const reason = t('app.agentiko.navigate.reason.dropped')
    recordNavigateNote(`navigate to ${proposal.route}`, 'not run: only one action runs per reply, and another action of this reply ran instead; the person was offered a link. Ask for it in a reply of its own, and do not say the page is open')
    chips.push({
      dropped: true,
      label: t('app.agentiko.navigate.not-run', { page: nameOf(proposal.route), reason }),
      navigateTo: proposal.route,
      ...(pageTitleOf(proposal.route) ? { pageTitle: pageTitleOf(proposal.route) as string } : {}),
      readOnly: true,
      reason,
      refused: true,
      verb: 'navigate',
    })
  }
  return chips
}
