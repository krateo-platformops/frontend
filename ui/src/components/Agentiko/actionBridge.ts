/**
 * Action bridge (component 6, read-only subset). The GOVERNING INVARIANT: Agentiko
 * never mutates and never reimplements behaviour — it drives the REAL portal by
 * compiling a proposal into a canonical `WidgetAction` and dispatching it through
 * the SAME `useHandleAction` dispatcher a Button/row-action uses.
 *
 * Deny-by-default: only the four read-only verbs are accepted; anything else (a
 * mutating rest, an unknown verb) is rejected here, never executed. The read-only
 * verbs are auto-applied (non-mutating); mutations are Phase 3 (gated by the real
 * control's own confirm).
 *
 * Proposals reach the bridge two ways, both produced by the orchestrator:
 *   - a portal tool call: a tool named for the verb, acknowledged by the agentiko-portal
 *     MCP server (portalTools.ts), or
 *   - a fenced ```portal-action {json}``` block in the assistant text (parsed +
 *     stripped here), the fallback for a prompt without the portal tools.
 */

import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type RouteObject } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { useRoutesContext } from '../../context/RoutesContext'
import type { WriteOrigin } from '../../hooks/provenance'
import type { SetDispatchOptions } from '../../hooks/runRestSet'
import { useHandleAction } from '../../hooks/useHandleActions'
import { t } from '../../i18n'
import type { ResourcesRefs, WidgetAction } from '../../types/Widget'

// applyResourceSet — the P1 applySet mutating branch (builder/fleet): an ORDERED set of up
// to 10 Krateo-scoped writes dispatched through the hook's handleActionSet → runRestSet,
// so the WHOLE set is gated behind ONE aggregated W0-4 blast-radius confirm.
import { applyResourceSet, type ApplyResourceSetOp, type ApplyResourceSetProposal } from './applyResourceSet'
// patchField — the day-2 mutating branch (a DISTINCT, explicitly-gated verb owned by the
// bridge, NOT a read-only registry entry): scoped by isPatchAllowed, dispatched through the
// SAME dispatcher so it flows through the W0-2 blast-radius gate.
import { applyChartVerb, isChartVerb } from './chartVerbs'
import { requestCompose } from './composeRequest'
import type { ComposeResult } from './composeRequest'
// The controller verbs register themselves into DRAFT_VERB_REGISTRY on load (controllerVerbs.ts).
import { isControllerVerb } from './controllerVerbs'
import { chipReason } from './legacyChips'
import { setNavigateMenuRoutes } from './navigateOutcome'
import { applyPatchField, type PatchFieldProposal } from './patchField'
// Import the preview handlers module for its side effect: it registers previewBlueprint /
// previewPage into READONLY_VERB_REGISTRY on load, so they are present before any apply().
import './previewHandlers'
// previewPage v2 (FE-P4) — the SANDBOX live-preview branch. Config-gated: when
// api.PREVIEW_SANDBOX_NAMESPACE is set, `previewPage` is intercepted BEFORE the
// read-only registry (it APPLIES drafts to the quarantined sandbox and renders the
// root's real widgetEndpoint); absent config the registry's v1 source preview runs
// untouched. See previewPageV2.ts / previewSandbox.ts.
import { onRecordStored } from './previewOwner'
import { applyPreviewPageV2, discardPreviewSandbox, ownAppliedPreview } from './previewPageV2'
import { createPreviewPageSession } from './previewSandbox'
import type { AgentikoActionChip } from './types'
import { DRAFT_VERB_REGISTRY, READONLY_VERB_REGISTRY } from './verbRegistry'

const MUTATING_VERBS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
/** The blueprints-page chart's default `namespace`: where `upgrade-impact` lives when config names none. */
const DEFAULT_BLUEPRINTS_NAMESPACE = 'krateo-blueprints'

const asRec = (value: unknown): Record<string, unknown> | undefined =>
  (value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined)

/** The widget cache is useInfiniteQuery — entries are `{ pages: Widget[], … }`.
 * Unwrap the last page (fullest cumulative state) before reading the widget. */
const unwrapWidget = (data: unknown): unknown => {
  const pages = asRec(data)?.pages
  return Array.isArray(pages) && pages.length ? pages[pages.length - 1] : data
}

/**
 * May the agent trigger THIS action on THIS widget?
 *
 * Everything except a form's submit is allowed: driving Sync, Pause, Update or Delete on a
 * mounted control is the "press the button for me" capability, it is already blast-radius gated,
 * and the button is one the user can see and press themselves.
 *
 * A FORM'S SUBMIT IS NEVER ALLOWED. Not gated, not opt-in, not configurable — refused.
 *
 * Owner decision, 2026-09-15: "the agent must never submit anything". The agent fills a form and
 * marks the fields it filled; a human presses the button. That is not a setting at its safest
 * value, it is the absence of the capability, and the difference matters: a setting acquires an
 * exception the first time someone is in a hurry.
 *
 * This was reachable by accident before. The submit action lives in `widgetData.actions` — the
 * same map this module scans — so `runAction` could dispatch it by id, and the portal's stated
 * invariant "Agentiko never submits" held only because nothing had asked the model to try. It
 * is enforced here now, and a companion lint in portal-kpo fails the build if any widget carries
 * the `krateo.io/agent-submittable` label, so the door cannot be reopened by configuration.
 *
 * Both submit shapes are covered. `submitActionId` is the static one; `submitActionSelector`
 * chooses the action at submit time from a field value (the "post locally or to a remote spoke"
 * pattern). Refusing only the static id would leave every conditional submit reachable, which is
 * the shape most worth refusing.
 */
export const mayAgentDispatch = (root: Record<string, unknown> | undefined, actionId: string): boolean => {
  const widgetData = asRec(asRec(root?.status)?.widgetData) ?? asRec(asRec(root?.spec)?.widgetData)
  const submitIds = new Set<string>()
  const staticId = widgetData?.submitActionId
  if (typeof staticId === 'string') {
    submitIds.add(staticId)
  }
  const selector = asRec(widgetData?.submitActionSelector)
  if (selector) {
    const fallback = selector.default
    if (typeof fallback === 'string') {
      submitIds.add(fallback)
    }
    for (const mapped of Object.values(asRec(selector.map) ?? {})) {
      if (typeof mapped === 'string') {
        submitIds.add(mapped)
      }
    }
  }

  return !submitIds.has(actionId)
}

/**
 * Find a REAL on-screen action (+ its resolved refs) in the live widget cache, by
 * the widget's name and the action id. Returns null when absent — a hallucinated
 * control is therefore a no-op, never a synthesized call.
 *
 * ACTIVE QUERIES ONLY, and that word is load-bearing. `getQueriesData` without a filter reads
 * the WHOLE react-query cache, which keeps unmounted entries for the gc window (5 minutes by
 * default). "On-screen" was therefore a claim this function did not enforce: the agent could
 * drive a control on a page the user had already navigated away from, or on a widget that had
 * unmounted underneath it, and the user would see a write land on something they were no longer
 * looking at. `type: 'active'` restricts the scan to queries with a live observer — i.e. a
 * widget actually mounted right now — which is what the surrounding safety story has always
 * assumed and what makes "the agent presses the control you can see" literally true.
 */
/**
 * A control WAS found but the agent may not drive it (it submits a form). Distinct from `null`,
 * which means no mounted widget of that name carries that action id.
 *
 * They used to share `null`, so a refused submit was reported as "no control X on this page" — an
 * assertion the reader can see is false, about a button plainly on screen. A18's contract is that
 * a verb which cannot act says SO; saying something untrue instead is worse than silence, because
 * it sends the person looking for a missing control rather than telling them the rule.
 */
export const SUBMIT_REFUSED = 'submit-refused'

const lookupAction = (
  queryClient: ReturnType<typeof useQueryClient>,
  widgetName: string | undefined,
  actionId: string | undefined,
): { action: WidgetAction; resourcesRefs: ResourcesRefs } | typeof SUBMIT_REFUSED | null => {
  if (!widgetName || !actionId) {
    return null
  }
  const entries = queryClient.getQueriesData<unknown>({ queryKey: ['widgets'], type: 'active' })
  for (const [, data] of entries) {
    const root = asRec(unwrapWidget(data))
    if (asRec(root?.metadata)?.name !== widgetName) {
      continue
    }
    // Read the RESOLVED status (widgetData + resourcesRefs, like WidgetRenderer), so
    // a templated action's refs (e.g. server-resolved toggle-pause-composition) are
    // present; spec.* holds the empty pre-template values. Falls back to spec.
    const status = asRec(root?.status)
    const spec = asRec(root?.spec)
    const actionsMap = asRec(asRec(status?.widgetData)?.actions ?? asRec(spec?.widgetData)?.actions)
    for (const arr of Object.values(actionsMap ?? {})) {
      if (!Array.isArray(arr)) {
        continue
      }
      const list: unknown[] = arr
      const match = list.find((entry) => asRec(entry)?.id === actionId)
      // A form's submit is refused outright; everything else is the ordinary press-the-button
      // capability. No synthesized call, no partial dispatch — but reported as a REFUSAL rather
      // than as a missing control, so the chip states the rule instead of a falsehood about the
      // page.
      if (match && !mayAgentDispatch(root, actionId)) {
        return SUBMIT_REFUSED
      }
      if (match) {
        const refs = asRec(status?.resourcesRefs) ?? asRec(spec?.resourcesRefs)
        return { action: match as WidgetAction, resourcesRefs: (refs ?? { items: [] }) as ResourcesRefs }
      }
    }
  }
  return null
}

/** The verb a real action will fire (from its resolved resourceRef; GET for navigate). */
const verbOf = (action: WidgetAction, resourcesRefs: ResourcesRefs): string => {
  // A copy action names no resource ref and writes nothing.
  const refId = 'resourceRefId' in action ? action.resourceRefId : undefined
  const ref = refId
    ? resourcesRefs.items.find((item) => item.id === refId)
    : undefined
  // A service action is a change with the verb it names.
  if (action.type === 'service') { return action.method }

  return ref?.verb ?? (action.type === 'navigate' || action.type === 'copy' || action.type === 'dismiss' ? 'GET' : 'POST')
}

/**
 * What the agent's press of a control dispatches: a change (a `rest` write, or a `service` change) is always
 * dispatched WITH its confirmation, whatever the chart says, so the person confirms it in the page. A service
 * action is a change to a service with the person's token, so it is never sent on the agent's word alone. The
 * step-up window a gated change opens is the person's: nothing here answers it.
 */
export const agentDispatchOf = (action: WidgetAction, resourcesRefs: ResourcesRefs): { mutating: boolean; toDispatch: WidgetAction; verb: string } => {
  const verb = verbOf(action, resourcesRefs)
  const mutating = MUTATING_VERBS.has(verb)

  return { mutating, toDispatch: mutating && (action.type === 'rest' || action.type === 'service') ? { ...action, requireConfirmation: true } : action, verb }
}

export interface PortalActionProposal {
  /** One of the read-only verbs; anything else is denied. */
  verb: string
  /** navigate: the client-side route (e.g. "/compositions/krateo-system/portal"). */
  route?: string
  /** setExtras: whitelisted URL scope params merged into the current path. */
  extras?: Record<string, string>
  /** openDrawer/openModal: a resourceRefId resolved against the page's refs. */
  resourceRefId?: string
  /** prefillForm: field-name → value to merge into the mounted create Form. */
  values?: Record<string, unknown>
  /** runAction: the widget name + action id of a REAL on-screen control to drive. */
  widget?: string
  actionId?: string
  title?: string
  /** patchField / applyResourceSet: the target object's namespace + name. */
  namespace?: string
  name?: string
  /** composeMove / composeAdd: the CONTAINER in the held page draft to place into, by CR name. */
  target?: string
  /** composeMove / composeAdd: where among the container's children, as the list reads now.
   *  Omitted means the end, exactly as dropping onto the container rather than between two of
   *  its children does. */
  at?: number
  /** composeAdd: the layout kind to CREATE (Row, Col, Flex, Card, Tabs). Exactly one of `layout`,
   *  `kind`, or (`name` + `resource`) — creating and placing are different operations. */
  layout?: string
  /** composeAdd: the WIDGET kind to create (Table, BarChart, Statistic — any of the forty-four).
   *  The agent's palette drop; `widgetData` carries the CRD's own required fields. */
  kind?: string
  /** composeAdd: the new widget's `widgetData`, in the CRD's own shape. Required LISTS may be
   *  omitted — the builder defaults them, exactly as the drop form does for a person. */
  widgetData?: Record<string, unknown>
  /** composeBind: the RESTAction to author — `{name, steps:[{name,path,verb?,dependsOn?}], filter}`. */
  action?: { name: string; steps: { name: string; path: string; verb?: string; dependsOn?: string }[]; filter: string }
  /** composeBind: an existing RESTAction to point at instead of authoring one. */
  actionRef?: { name: string; namespace?: string }
  /** composeBind: `widgetDataTemplate` entries — which widgetData path each jq expression fills. */
  dataTemplate?: { forPath: string; expression: string }[]
  /** composeBind: `resourcesRefsTemplate` entries — children generated one per item. */
  refsTemplate?: { iterator: string; template: { resource?: string; name?: string } }[]
  /** composeMove / composeAdd: the CRD plural of the thing being placed. */
  resource?: string
  /** previewBlueprint (Wave 4): the chart to helm-render dry-run ({url, version?,
   * repo?}); `values` above (shared with prefillForm) carries the render values. */
  chart?: { url: string; version?: string; repo?: string }
  /** previewBlueprint INLINE-DRAFT mode (FE-B1): the draft chart tree as
   * {"<path>": "<content>"} — exactly ONE of `chart` | `rawTemplates` | `check` may be set. */
  rawTemplates?: Record<string, string>
  /** previewBlueprint / previewPage BY REFERENCE: a specialist's passing `checkId` (validate_chart for a chart,
   * validate_draft for a page). The host resolves it to that call's draft before dispatch
   * (resolveCheckedPreviews), sets it as `rawTemplates` or `widgets` and keeps the id as the draft's build;
   * the handler reads only those. */
  check?: string
  /** explainUpgradeImpact (Wave 4): the TARGET blueprint version to diff the installed
   * composition against. Read-only — forwards {namespace, name, to} to the server-side
   * `upgrade-impact` RESTAction (over snowplow /call), which fetches the CompositionDefinition,
   * helm-render `/diff`s installed-vs-target, and shapes the result. Shows what a gated Update
   * would change (added/removed/modified objects + whether the values schema changed) BEFORE
   * the Update runAction is proposed. `name`/`namespace` above scope the composition. */
  toVersion?: string
  /** previewPage (Wave 4): the proposed widget CR objects, shown as a read-only
   * source-preview drawer (kind/name headline + collapsible YAML each). */
  widgets?: unknown[]
  /** previewPage (#106): OPTIONAL sidebar hint for the page's auto-generated nav entry
   * ({label?, icon?, order?}); the portal synthesizes a nav fragment from the page's
   * `page-<slug>` root so the sidebar entry publishes WITH the page. All fields default. */
  nav?: { label?: string; icon?: string; order?: number }
  /** previewRestDef (Wave 4): a RestDefinition CR draft — previewed as YAML plus a
   * client-side summary of its mapped verbs/paths. */
  restDefinition?: Record<string, unknown>
  /** patchField (day-2, MUTATING): the on-page composition's GVR (from the page-context
   * `resource`), the single spec field to change (a `spec.<key>` path or a bare key), and
   * its new value. Routed through the W0-2 blast-radius gate; scoped by isPatchAllowed. */
  gvr?: { group: string; version: string; resource: string }
  field?: string
  value?: unknown
  /** applyResourceSet (builder/fleet, MUTATING): an ORDERED list of up to 10 write ops
   * ({verb, gvr, namespace, name?, payload?}) applied via the W0-4 set fabric — ONE
   * aggregated blast-radius confirm for the whole set, sequential dispatch, stop on
   * first error. Scoped by isApplySetAllowed (Krateo groups / core ConfigMaps only). */
  ops?: ApplyResourceSetOp[]
  /** publishBlueprint (FE-BP6) / publishPage (FE-BP7) / publishRestDef (FE-KOG-PR), MUTATING: the
   * publish of a blueprint chart / a portal page / a KOG API mapping. The model emits ONLY these
   * repo-coordinate scalars — PREFILLS for the destination form the human confirms; the HOST builds
   * ONE BuilderPublish claim from the HELD previewed draft. All optional. (The GitHub-path fields —
   * configurationRef, message, body — went with that path, 2026-09-25: nothing read them.) */
  owner?: string
  repo?: string
  base?: string
  /** Human-readable label for the auto-applied action chip. */
  label?: string
  /** chartPut / chartDelete: the chart-relative path of the file (chartVerbs.ts). */
  path?: string
  /** chartPut: the WHOLE file, as text. */
  content?: string
  /** chartLink: the dependent node id, and the node it waits for. */
  from?: string
  to?: string
  /** chartLink: wait for the target to be READY (its readyWhen), not only to exist. */
  ready?: boolean
  /** chartLink: set the TARGET's readyWhen as part of the edge. */
  readyWhen?: string | null
  /** chartLink: remove the edge instead of adding it. */
  unlink?: boolean
  /** controllerStart (controllerVerbs.ts): the API group the Kinds are served in, and the base URL
   *  every request goes to (`name` above names the controller). */
  apiGroup?: string
  baseUrl?: string
  /** controllerStart: exactly one source for the OpenAPI document — a URL the browser reads as
   *  nobody, the document's text, or the document the person attached in the rail. */
  specUrl?: string
  specText?: string
  specAttached?: boolean
  /** controllerStart: for a document over the draft budget, the paths this controller serves. */
  paths?: string[]
  /** controllerPlace: the document's resource group to place as a Kind (`pet`, `store`). */
  group?: string
  /** controllerMapVerb: which verb of the Kind (`kind` above) — create, get, findby, update, delete —
   *  and the operation it maps to (`method` + `path` above), or `omit: true` to leave it out. */
  restAction?: string
  method?: string
  omit?: boolean
  /** controllerSetIdentifiers / controllerSetStatusFields: the WHOLE list, by field name. */
  identifiers?: string[]
  statusFields?: string[]
  /** controllerBindId: the path parameter (`keyId`); the CR field it is read from (`status.id`) rides `field` above. */
  param?: string
  /** controllerSetExcludedFields: the WHOLE list of fields the generated spec leaves out. */
  excludedFields?: string[]
  /** controllerSetItemsPath: the findby envelope's collection (`.data`), or null to clear it. */
  itemsPath?: string | null
  /** controllerSetConfigurationFields: the WHOLE list of header / query parameters read from the Configuration. */
  configurationFields?: { name: string; in: string }[]
}

/** One spotlight step in a guided tour: a semantic anchor + popover copy. */
export interface AgentikoTourStep {
  /** Semantic anchor resolved to a DOM element (nav:<Label> / action:<Label> / text:<substring>). */
  anchor: string
  title: string
  description: string
}

export interface PortalTour {
  steps: AgentikoTourStep[]
}

const PROPOSAL_FENCE = /```portal-action\s*\n([\s\S]*?)```/g
const SUGGEST_FENCE = /```portal-suggest\s*\n([\s\S]*?)```/g
const TOUR_FENCE = /```portal-tour\s*\n([\s\S]*?)```/g

// Un-fenced fallback: the orchestrator sometimes drops the ```fence``` and emits the directive JSON
// as a bare line (observed live: a raw `{"verb":"navigate","route":"/blueprints",…}` in the prose).
// We parse those too — so the action still FIRES (the deny-by-default verb check applies downstream
// exactly as for the fenced form) instead of silently no-op'ing — and strip them so the raw JSON
// never renders to the user. One line per object (the model emits each directive on its own line).
const PROPOSAL_BARE = /^[ \t]*(\{[^\n]*?"verb"\s*:[^\n]*\})[ \t]*,?[ \t]*$/gm
const TOUR_BARE = /^[ \t]*(\{[^\n]*?"steps"\s*:[^\n]*\})[ \t]*,?[ \t]*$/gm

export interface AgentikoDirectives {
  /** Assistant prose with all directive fences stripped out. */
  cleanedText: string
  /** Read-only actions to auto-apply. */
  proposals: PortalActionProposal[]
  /** Context-derived follow-up prompts to render as one-tap chips. */
  suggestions: string[]
  /** A guided spotlight tour to start, if proposed. */
  tour?: PortalTour
}

/**
 * Extract + STRIP the directive fences (`portal-action`, `portal-suggest`,
 * `portal-tour`) from assistant text. The JSON never shows to the user — actions
 * become chips, suggestions become quick-prompt chips, a tour starts a spotlight
 * walkthrough. Malformed blocks are dropped.
 */
/**
 * Strip raw tool-call echoes the model occasionally emits (e.g. a failed document fetch surfacing as
 * "Malformed function call: print(default_api.fetch(...))"). These are backend artifacts, never meant
 * for the user. Applied to BOTH the streaming accumulator and the finalized text so they never flash.
 */
export const sanitizeChatText = (text: string): string => {
  // #103 (EdmondDantes21): preserve the agent's fenced code/YAML output (it used to be stripped
  // wholesale). Stash every non-directive fence so the un-fenced manifest/CLI strips below cannot reach
  // INSIDE a ```yaml block, then restore verbatim at the end. Sentinel is plain ASCII, never in agent
  // text. Only DIRECTIVE fences (portal-action/-suggest/-tour) below stay stripped.
  const fences: string[] = []
  const cleaned = text
    // 1. Fenced code blocks (kubectl/YAML manifests the model echoes at the create step). Agentiko
    //    drives the portal UI — it never needs to show code; the user provisions via the form's Create
    //    button. NOTE: affects only the RENDERED text — the raw buffer keeps the directive fences
    //    (```portal-action/-suggest/-tour```) so finalize still parses them.
    .replace(/```portal-(?:action|suggest|tour)\s*\n[\s\S]*?```/g, '')
    // an unclosed DIRECTIVE fence still streaming -> strip to end (no mid-stream flash)
    .replace(/```portal-(?:action|suggest|tour)[\s\S]*$/g, '')
    // #103: stash every remaining (non-directive) fence; restored verbatim at the end.
    .replace(/```[\s\S]*?```/g, (block) => `[[FENCE:${fences.push(block) - 1}]]`)
    .replace(/```[\s\S]*$/g, (block) => `[[FENCE:${fences.push(block) - 1}]]`)
    // 2. Un-fenced manifests the model emits as PLAIN text (the variant the fence strip misses, seen
    //    live): a `cat <<EOF … EOF` heredoc (closed, then an unclosed one still streaming) and a bare
    //    `apiVersion:`-rooted YAML block up to the next blank line.
    .replace(/<<-?\s*['"]?EOF['"]?[\s\S]*?\n[ \t]*EOF\b/gi, '')
    .replace(/<<-?\s*['"]?EOF\b[\s\S]*$/gi, '')
    // 3. Bare CLI command lines — Agentiko has no terminal step; the Create button is the mechanism.
    .replace(/^[ \t]*(kubectl|helm|krateoctl)\b[^\n]*$/gim, '')
    // 4. Imperative lead-ins that send the user to a terminal (else stripping the command leaves a
    //    dangling "run this:"). Gated on terminal/CLI words so ordinary "apply the filter" prose survives.
    .replace(/^[ \t]*[^\n]*\b(run|apply|paste|execute)\b[^\n]*\b(terminal|the following command|kubectl|manifest|this command)\b[^\n]*$/gim, '')
    .replace(/^[ \t]*[^\n]*\bin your terminal\b[^\n]*$/gim, '')
    // 5. Raw tool-call echoes (a failed doc-fetch etc.) in any wrapper, not just the one signature.
    .replace(/^[ \t]*[^\n]*(Malformed function call|default_api\.|tool_code|tool_outputs|<tool_call)[^\n]*$/gim, '')
    // 6. Residual un-fenced directive JSON: a bare `{"verb":…}` action or `{"steps":…}` tour the model
    //    emitted without a ```fence```. parseAgentikoDirectives parses + strips the valid ones (so they
    //    FIRE); this catches a malformed leftover, AND — second pattern — a still-streaming incomplete
    //    object (`{… "verb": …` with no closing brace yet) so it never flashes mid-stream.
    .replace(/^[ \t]*\{[^\n]*"(?:verb|steps)"\s*:[^\n]*\}[ \t]*,?[ \t]*$/gim, '')
    .replace(/^[ \t]*\{[^\n}]*"(?:verb|steps)"\s*:[^\n}]*$/gim, '')
    // tidy the gaps the removals leave
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '')
  // #103: restore the preserved fenced blocks verbatim so the agent's code/YAML renders.
  return cleaned.replace(/\[\[FENCE:(\d+)\]\]/g, (_match, index: string) => fences[Number(index)] ?? '')
}

/**
 * WHICH of a reply's proposals actually run.
 *
 * At most ONE action per reply (plus one form fill after it) is enforced here rather than merely requested in the prompt: a model
 * that emits two navigates — or a duplicated tool_call alongside a fenced block — would otherwise
 * run them in sequence, flashing the page A then B while only the last chip's label matches what
 * the reader ends up looking at.
 *
 * COMPOSE IS THE EXCEPTION, because that reasoning is about actions that MOVE THE PAGE. A compose
 * verb edits the held draft and navigates nothing, so there is no flash to prevent — and authoring
 * genuinely takes more than one directive. Creating a Table and binding it to its data is ONE
 * intent expressed in two verbs, and it cannot be expressed in one.
 *
 * Under the flat cap the bind was silently dropped. Observed, not theorised: the agent created an
 * empty Table, then described in prose the binding the host had just prevented it from performing
 * — "bound it to a multi-stage RESTAction … using quantity.jq" — and every downstream signal
 * agreed with it. It was right about what should happen and had no way to know it had not.
 *
 * The caller awaits them SEQUENTIALLY (with no-await-in-loop disabled at that site) because the
 * order is load-bearing: a bind names the widget the create just made, so running them
 * concurrently would race the second against a file the first has not written yet. That rule
 * guards against serialising INDEPENDENT work; this work is not independent.
 */
/** The verbs that edit the HELD DRAFT rather than the page. */
export { droppedNavigateChips } from './navigateOutcome'
export const COMPOSE_VERBS = new Set(['composeMove', 'composeAdd', 'composeBind'])

// A chart verb and a controller verb edit the held draft too (chartVerbs.ts, controllerVerbs.ts), so
// they are authoring in the same sense: a reply may start a controller, place a Kind and settle its
// conflict, in that order.
export const isComposeVerb = (verb: string): boolean => COMPOSE_VERBS.has(verb) || isChartVerb(verb) || isControllerVerb(verb)

/**
 * The proposals to apply, in order.
 *
 * A reply that mixes compose with something else is answered as the AUTHORING it is: the compose
 * sequence runs and the rest is dropped. Mixing is not a shape the prompt asks for, and choosing
 * the page-moving action over the draft edits would apply the half the user did not ask about.
 *
 * A CONTROLLER RUN MAY END IN ITS PREVIEW. "Place Pet, omit findby, then preview it" is one request,
 * and without this the preview was dropped and the turn ended with chips until the person asked
 * again. One previewRestDef written AFTER the last controller verb runs last, once every edit has
 * settled; one written before them would render the draft as it was, so it is dropped. The caller
 * skips it when an edit of the run was refused (previewSkippedChip). publishRestDef never rides along.
 */
export const selectProposalsToRun = (
  toolProposals: readonly PortalActionProposal[],
  textProposals: readonly PortalActionProposal[],
): PortalActionProposal[] => {
  const ordered = [...toolProposals, ...textProposals]
  const composeRun = ordered.filter((candidate) => isComposeVerb(candidate.verb))
  if (!composeRun.length) {
    const [first, ...rest] = ordered
    if (!first) {
      return []
    }
    // A form fill moves no page, so one may follow the reply's action: "open the alert form and fill it"
    // is one reply. The Form applies a draft set before it mounts when it mounts.
    const fill = first.verb === 'prefillForm' ? undefined : rest.find((candidate) => candidate.verb === 'prefillForm')
    return fill ? [first, fill] : [first]
  }
  let lastControllerEdit = -1
  ordered.forEach((candidate, index) => {
    if (isControllerVerb(candidate.verb)) { lastControllerEdit = index }
  })
  const preview = lastControllerEdit < 0
    ? undefined
    : ordered.slice(lastControllerEdit + 1).find((candidate) => candidate.verb === 'previewRestDef')
  return preview ? [...composeRun, preview] : composeRun
}

export const parseAgentikoDirectives = (text: string): AgentikoDirectives => {
  const proposals: PortalActionProposal[] = []
  const suggestions: string[] = []
  let tour: PortalTour | undefined

  let cleaned = text.replace(PROPOSAL_FENCE, (_match, body: string) => {
    try {
      const parsed = JSON.parse(body.trim()) as PortalActionProposal
      if (parsed && typeof parsed.verb === 'string') {
        proposals.push(parsed)
      }
    } catch {
      // Malformed proposal block — drop it.
    }
    return ''
  })

  cleaned = cleaned.replace(SUGGEST_FENCE, (_match, body: string) => {
    try {
      const parsed = JSON.parse(body.trim()) as unknown
      if (Array.isArray(parsed)) {
        suggestions.push(...parsed.filter((entry): entry is string => typeof entry === 'string'))
      }
    } catch {
      // Malformed suggest block — drop it.
    }
    return ''
  })

  cleaned = cleaned.replace(TOUR_FENCE, (_match, body: string) => {
    try {
      const parsed = JSON.parse(body.trim()) as PortalTour
      const steps = Array.isArray(parsed?.steps)
        ? parsed.steps.filter((step) => step && typeof step.anchor === 'string' && typeof step.title === 'string')
        : []
      if (steps.length) {
        tour = { steps }
      }
    } catch {
      // Malformed tour block — drop it.
    }
    return ''
  })

  // Un-fenced fallback (the model forgot the ```fence```): parse a bare `{"verb":…}` action / a bare
  // `{"steps":…}` tour so it FIRES, and strip it so it never renders as literal JSON. Only strips a
  // line that parses as the expected shape — a malformed line is left for sanitizeChatText/display.
  cleaned = cleaned.replace(PROPOSAL_BARE, (match, body: string) => {
    try {
      const parsed = JSON.parse(body) as PortalActionProposal
      if (parsed && typeof parsed.verb === 'string') {
        proposals.push(parsed)
        return ''
      }
    } catch { /* not valid JSON — leave it */ }
    return match
  })
  cleaned = cleaned.replace(TOUR_BARE, (match, body: string) => {
    try {
      const parsed = JSON.parse(body) as PortalTour
      const steps = Array.isArray(parsed?.steps)
        ? parsed.steps.filter((step) => step && typeof step.anchor === 'string' && typeof step.title === 'string')
        : []
      if (steps.length) {
        tour = tour ?? { steps }
        return ''
      }
    } catch { /* not valid JSON — leave it */ }
    return match
  })

  return { cleanedText: sanitizeChatText(cleaned).trim(), proposals, suggestions, tour }
}

/**
 * A18 — a verb that cannot act SAYS SO.
 *
 * `apply` returned null for every refusal: an unknown verb, an argument failing its schema, a write
 * verb reaching the read path, a `runAction` whose target control is not mounted on this page. The
 * provider drops a null chip, so all of those were indistinguishable from the agent simply ignoring
 * the request — no chip, no message, nothing.
 *
 * Silence is the worst available answer. The person asked for something specific and the portal
 * declined; naming the refused verb at least points them at the right question. Read-only, so it
 * reads as an outcome rather than an action taken.
 */
export const refused = (verb: string, reason?: string): AgentikoActionChip => ({
  label: reason
    ? `${verb} — this portal did not run it (${reason})`
    : `${verb} — this portal did not run it`,
  readOnly: true,
  ...(chipReason(reason) ? { reason: chipReason(reason) } : {}),
  refused: true,
  verb,
})

/**
 * True for the chip of a verb the portal refused (`refused` here, `refuse` in controllerVerbs.ts, `refusal`
 * in chartVerbs.ts). A chip saved before the field is given it when its conversation is read back
 * (legacyChips.ts), so nothing here reads the label.
 */
export const isRefusedChip = (chip: AgentikoActionChip): boolean => chip.refused === true

/** The chip for a trailing preview skipped because an edit before it was refused — the draft is not what the reply meant. */
export const previewSkippedChip = (refusedEdit: string): AgentikoActionChip =>
  refused('previewRestDef', `an edit before it was refused, so the draft is not what this reply described: ${refusedEdit}`)

/** The read-only link chip after a publish pushed a branch: the person opens the change request in their own SCM. */
export const openChangeRequestChip = (url: string): AgentikoActionChip =>
  ({ label: t('app.builder.host.open-change-request'), readOnly: true, url, verb: 'openChangeRequest' })

/**
 * The bridge hook. `apply` compiles ONE proposal to a canonical action and drives
 * the real dispatcher, returning the chip to show (or null if denied / not
 * drivable). Reuses `useHandleAction`, so RBAC + the URL-merge semantics are
 * exactly those of a hand-clicked control.
 */
/** Flatten the registered route tree to its concrete path patterns (excluding the `*` catch-all), so
 * a navigate target can be validated against REAL routes — a hallucinated path (`/admin`,
 * `/compositions/new`) matches nothing and is dropped, instead of "opening" a 404 the chat claims is X. */
const collectRoutePatterns = (routes: RouteObject[]): string[] => {
  const out: string[] = []
  const walk = (rs: RouteObject[]): void => {
    for (const route of rs) {
      if (typeof route.path === 'string' && route.path && route.path !== '*') {
        out.push(route.path)
      }
      if (route.children) {
        walk(route.children)
      }
    }
  }
  walk(routes)
  return out
}

/**
 * A refusal, plus where the thing could have gone.
 *
 * The alternatives land in the chip's own text rather than in a side channel, because both readers
 * need them and neither has another route to them: the person sees why the drop was refused and
 * what to drag it onto instead, and the model — which reads its own chips back as turn history —
 * gets the corrected proposal handed to it instead of guessing a second time.
 */
const composeRefusal = (verb: string, result: ComposeResult, fallback: string): AgentikoActionChip => {
  const reason = result.reason ?? fallback
  return refused(verb, result.where?.length ? `${reason} — it would fit in ${result.where.join(', ')}` : reason)
}

/**
 * `beforePreviewApply` is the draft-record WRITE-AHEAD (useDraftAutosave.flush): a live page preview
 * runs it before its first sandbox write. `afterPreviewApply` hears a live page preview that
 * SUCCEEDED (useDraftAutosave.markPageApplied). Both optional — absent, previews behave as before.
 */
export const useAgentikoActionBridge = (
  beforePreviewApply?: () => Promise<unknown>,
  afterPreviewApply?: (widgets: Record<string, unknown>[]) => unknown,
  // An agent proposal that edits the held draft: the draft's record may then name the thread.
  onAgentDraftProposal?: () => void,
  // The OpenAPI document attached in the rail — controllerStart {specAttached: true} reads it.
  readAttachedSpec?: () => string | null,
) => {
  const { handleAction, handleActionSet } = useHandleAction()
  const queryClient = useQueryClient()
  const { menuRoutes, routes } = useRoutesContext()
  useEffect(() => {
    setNavigateMenuRoutes(menuRoutes)
  }, [menuRoutes])
  const routePatterns = useMemo(() => collectRoutePatterns(routes), [routes])
  // The table as it is NOW: navigate waits for the Builders to load, and the closure's `routePatterns` predates that.
  const routePatternsRef = useRef(routePatterns)
  routePatternsRef.current = routePatterns
  const currentRoutePatterns = useCallback(() => routePatternsRef.current, [])
  // previewBlueprint render transport. PREFERRED: the server-side `blueprint-render`
  // RESTAction fetched via snowplow `/call` (snowplowBaseUrl + frontendNamespace) — the
  // ClusterIP-only render service is never browser-exposed. FALLBACK: the legacy direct
  // browser fetch (renderBaseUrl = RENDER_API_BASE_URL). Neither → a graceful "unavailable"
  // chip (zero network).
  const { config } = useConfigContext()
  const snowplowBaseUrl = config?.api.SNOWPLOW_API_BASE_URL
  const frontendNamespace = config?.params.FRONTEND_NAMESPACE
  const blueprintsNamespace = config?.api.BLUEPRINTS_NAMESPACE?.trim() || DEFAULT_BLUEPRINTS_NAMESPACE
  const renderBaseUrl = config?.api.RENDER_API_BASE_URL
  // FE-P4: the quarantined preview sandbox. Absent/empty = previewPage v2 OFF (v1
  // source preview) AND the applyResourceSet widgets/restactions carve-out fully closed.
  const sandboxNamespace = config?.api.PREVIEW_SANDBOX_NAMESPACE
  // The provider-scoped teardown session for the CURRENT live preview (epoch-guarded:
  // a stale drawer-close never deletes a newer preview's drafts). One per bridge owner.
  const [previewPageSession] = useState(createPreviewPageSession)

  // `origin` is the W0-3 provenance tag the provider passes at dispatch time (actor:'agent'
  // + its session id + the user's latest prompt). It is threaded into EVERY dispatch this
  // bridge drives, so a write reached through runAction / patchField / applyResourceSet is
  // audited as agent-originated; read-only verbs carry it harmlessly (no write → no record).
  //
  // `dispatch.onConfirmed` is heard only by `applyResourceSet` — the one branch a caller needs the
  // gate's moment from: a person's Publish starts its X5 span when the blast-radius confirm is
  // answered (SetDispatchOptions.onConfirmed). Every other branch ignores it.
  const apply = useCallback(async (proposal: PortalActionProposal, origin?: WriteOrigin, dispatch?: Pick<SetDispatchOptions, 'onConfirmed'>): Promise<AgentikoActionChip | null> => {
    if (origin?.actor === 'agent' && (isComposeVerb(proposal.verb) || proposal.verb === 'previewBlueprint' || proposal.verb === 'previewPage')) {
      onAgentDraftProposal?.()
    }
    // runAction: drive a REAL on-screen control (Sync/Pause/Edit/Delete) through the
    // SAME useHandleAction dispatcher the button uses — never a synthesized call. On a
    // mutating verb, requireConfirmation is FORCED (never trusted from the model), so the
    // dispatcher's own modal.confirm is the binding HITL gate; the user confirms.
    /**
     * composeMove / composeAdd — restructure the HELD PAGE DRAFT.
     *
     * The agent names the INTENT and the builder decides. It deliberately does not compute the
     * resulting YAML (which `previewPage`'s rawTemplates would let it do), because then the agent
     * and the canvas would each decide what a container may hold and the two would drift. One
     * kernel — `planMove` / `planAdd` — answers for a drag, a tree action and a proposal alike.
     *
     * Not a write in the sense the read-only rule means: this rewrites bytes in a draft the person
     * is already looking at. It does not reach the apiserver, does not publish, and does not
     * submit; the preview gate and the human-raised change request are untouched.
     */
    /**
     * THE CHIP REPORTS WHAT HAPPENED, not what was asked for.
     *
     * These used to emit and immediately return a success label. On the demo cluster that produced
     * "Added a Card inside page-x", READ-ONLY and with no error, while the canvas had no card —
     * the builder had never applied it and nothing said so. The refusal was not missing, it was
     * discarded: planAdd/planMove compute a precise reason and it died at the bus boundary.
     *
     * `requestCompose` awaits the builder's answer, so a refusal becomes the chip's text and
     * reaches the model as an environment signal it can act on.
     */
    // chartPut / chartDelete / chartLink — a chart already open in the Blueprint Builder, edited
    // through the same batch bus and edge kernel a person's edits take (chartVerbs.ts).
    const chartChip = applyChartVerb(proposal)
    if (chartChip) {
      return chartChip
    }
    if (proposal.verb === 'composeMove') {
      if (!proposal.widget || !proposal.target) {
        return refused('composeMove', 'a move needs both the widget to move and the container to move it into')
      }
      const result = await requestCompose({ at: proposal.at, op: 'move', target: proposal.target, widget: proposal.widget })
      if (!result.applied) {
        return composeRefusal('composeMove', result, 'the builder did not apply the move')
      }
      return { label: t('app.agentiko.action-chip.moved', { target: proposal.target, widget: proposal.widget }), readOnly: true, verb: 'composeMove' }
    }

    if (proposal.verb === 'composeAdd') {
      if (!proposal.target) {
        return refused('composeAdd', 'an add needs the container to add into')
      }
      if (proposal.layout) {
        const result = await requestCompose({ at: proposal.at, layout: proposal.layout, op: 'addContainer', target: proposal.target })
        if (!result.applied) {
          return composeRefusal('composeAdd', result, 'the builder did not apply the add')
        }
        return { label: t('app.agentiko.action-chip.added-layout', { layout: proposal.layout, target: proposal.target }), readOnly: true, verb: 'composeAdd' }
      }
      /*
       * CREATING A WIDGET — the arm whose absence made this verb answer the wrong question.
       *
       * With only `layout` and `name`+`resource`, an agent asked for "a table of pods" had no way
       * to say "make one". It said "place one", named a Table that did not exist, and the page
       * published clean with a hole in it. Checked BEFORE the place arm because a proposal that
       * carries `kind` is unambiguously a creation, whatever else it carries.
       */
      if (proposal.kind) {
        if (!proposal.name) {
          return refused('composeAdd', 'creating a widget needs a name for it — it becomes the CR\'s name')
        }
        const result = await requestCompose({
          at: proposal.at,
          kind: proposal.kind,
          name: proposal.name,
          op: 'addWidget',
          target: proposal.target,
          widgetData: proposal.widgetData,
        })
        if (!result.applied) {
          return composeRefusal('composeAdd', result, 'the builder did not create the widget')
        }
        return { label: t('app.agentiko.action-chip.created', { kind: proposal.kind, name: proposal.name, target: proposal.target }), readOnly: true, verb: 'composeAdd' }
      }
      if (proposal.name && proposal.resource) {
        const result = await requestCompose({ at: proposal.at, name: proposal.name, op: 'addExisting', resource: proposal.resource, target: proposal.target })
        if (!result.applied) {
          return composeRefusal('composeAdd', result, 'the builder did not place the widget')
        }
        return { label: t('app.agentiko.action-chip.placed', { name: proposal.name, target: proposal.target }), readOnly: true, verb: 'composeAdd' }
      }
      // Ambiguous is refused rather than guessed: creating a container, creating a widget and
      // placing an existing one write different things, and inferring which was meant is how a
      // proposal silently creates a file nobody asked for.
      return refused('composeAdd', 'an add needs a layout kind to create, a widget kind plus a name to create, or the name and resource of an existing widget')
    }

    /*
     * POINTING A WIDGET AT ITS DATA — the agent's half of the Data modal.
     *
     * Creating a Table is half an answer: a Table with no `apiRef` renders an empty frame. This
     * authors the RESTAction (or names one that exists), sets `apiRef`, and fills
     * `widgetDataTemplate` / `resourcesRefsTemplate`. Like the other compose verbs it names the
     * INTENT and lets the builder decide — the bytes are not computed here.
     */
    if (proposal.verb === 'composeBind') {
      if (!proposal.widget) {
        return refused('composeBind', 'binding data needs the widget to bind, by CR name')
      }
      const result = await requestCompose({
        action: proposal.action,
        actionRef: proposal.actionRef,
        dataTemplate: proposal.dataTemplate,
        op: 'bindData',
        refsTemplate: proposal.refsTemplate,
        widget: proposal.widget,
      })
      if (!result.applied) {
        return composeRefusal('composeBind', result, 'the builder did not bind the data')
      }
      const source = proposal.action ? proposal.action.name : (proposal.actionRef?.name ?? 'its templates')
      return { label: t('app.agentiko.action-chip.bound', { source, widget: proposal.widget }), readOnly: true, verb: 'composeBind' }
    }

    if (proposal.verb === 'runAction') {
      const found = lookupAction(queryClient, proposal.widget, proposal.actionId)
      if (found === SUBMIT_REFUSED) {
        // The control exists and is mounted; the agent simply may not press it. Say that, so the
        // person is told the rule rather than sent hunting for a button that is on their screen.
        return refused(
          'runAction',
          `${proposal.actionId ?? 'that control'} submits ${proposal.widget ?? 'this form'} — Agentiko never submits. The form is filled; press the button to submit it.`,
        )
      }
      if (!found) {
        // A18: the unmounted-control case. lookupAction reports "no cached widget of that name
        // carries that action id", so the reason is worded as "no such control on this page" —
        // NOT "not mounted", which would claim knowledge of a lifecycle this lookup never sees.
        // Returning null here was the last silent refusal in the bridge: the person asked for a
        // specific control and got nothing back at all.
        return refused('runAction', `no control ${proposal.actionId ?? '?'} on ${proposal.widget ?? 'this page'}`)
      }
      const { mutating, toDispatch, verb } = agentDispatchOf(found.action, found.resourcesRefs)
      await handleAction(toDispatch, found.resourcesRefs, undefined, undefined, origin)
      return { label: proposal.label ?? `${verb} ${proposal.widget ?? ''}`.trim(), readOnly: !mutating, verb: 'runAction' }
    }

    // patchField: the day-2 MUTATING branch. A SCOPED merge-patch of ONE spec field of the
    // on-page composition, compiled into a PATCH `rest` WidgetAction and dispatched through
    // this SAME useHandleAction dispatcher — so it hits runRest's W0-2 blast-radius gate (the
    // human confirms the exact diff). applyPatchField enforces the isPatchAllowed scoping
    // kernel (composition-only + single simple spec field) and returns null on any reject,
    // so a denied patch is a no-op exactly like an unknown verb — NEVER a bypass of the gate.
    if (proposal.verb === 'patchField') {
      // Bind the agent origin into the dispatcher the branch uses (patchField itself stays
      // origin-agnostic): the resulting PATCH is audited as agent-originated (W0-3).
      // A18: applyPatchField returns null ONLY on an isPatchAllowed reject — a denial with no
      // human decision in it — so it is safe to name as a refusal.
      return (await applyPatchField(proposal as unknown as PatchFieldProposal, {
        handleAction: (action, resourcesRefs) => handleAction(action, resourcesRefs, undefined, undefined, origin),
      })) ?? refused('patchField')
    }

    // applyResourceSet: the P1 applySet MUTATING branch (builder/fleet). An ORDERED set of
    // up to 10 Krateo-scoped writes compiled into the W0-4 fabric's WriteOps and dispatched
    // via handleActionSet → runRestSet — ONE aggregated blast-radius confirm for the WHOLE
    // set (ordered op list + per-op irreversible flag), sequential dispatch, stop on first
    // error. applyResourceSet enforces the isApplySetAllowed scoping kernel (≤10 ops;
    // groups ending in .krateo.io, or core ConfigMaps only) and returns null on any reject
    // or on the human's decline — a denied set is a no-op, NEVER a bypass of the gate.
    // A18 STOPS HERE, deliberately. applyResourceSet returns null for TWO different reasons —
    // an isApplySetAllowed reject, and the human declining the W0-4 blast-radius confirm — and
    // they are indistinguishable at this call site. A blanket refusal chip would accuse the portal
    // of refusing a decision the user had just made themselves, which is a worse lie than silence.
    // Splitting that null into denied-vs-declined is the remaining sliver of A18.
    if (proposal.verb === 'applyResourceSet') {
      // Same origin binding for the set fabric: the ONE per-set audit record (W0-3) carries
      // actor:'agent' + the session/prompt context. `sandboxNamespace` arms the A.3
      // carve-out: widget-CR / restactions ops are allowed ONLY into that exact
      // namespace (absent config = they are always denied — never hand-applied).
      return applyResourceSet(proposal as unknown as ApplyResourceSetProposal, {
        handleActionSet: (ops) => handleActionSet(ops, origin, dispatch),
        ...(sandboxNamespace ? { sandboxNamespace } : {}),
      })
    }

    // previewPage v2 (FE-P4): with a configured sandbox, previewPage becomes the LIVE
    // preview — validate (ajv, co-located schemas) → rewrite to the sandbox → apply via
    // the SAME runRestSet fabric (confirm skipped ONLY because every op is verified
    // sandbox-confined; provenance still records) → drawer on the root draft's REAL
    // widgetEndpoint → teardown on close. Absent config: falls through to the registry's
    // v1 zero-network source preview, byte-identical to before this branch existed.
    if (proposal.verb === 'previewPage' && sandboxNamespace) {
      // A18: same treatment — a v2 preview that cannot run is a denial, not a user decision.
      return (await applyPreviewPageV2(proposal, {
        handleActionSet: (ops, options) => handleActionSet(ops, origin, options),
        sandboxNamespace,
        session: previewPageSession,
        sessionId: origin?.agentSessionId ?? 'unattributed',
        // A.2.35 warm-up gate: hold the drawer until the root's serve resolves all children.
        ...(snowplowBaseUrl ? { snowplowBaseUrl } : {}),
        ...(beforePreviewApply ? { beforeApply: beforePreviewApply } : {}),
        ...(afterPreviewApply ? { afterApply: afterPreviewApply } : {}),
      })) ?? refused('previewPage')
    }

    // DRAFT verbs (verbRegistry DRAFT_VERB_REGISTRY — the controller verbs): they edit the held draft
    // through the builder's own kernels and buses, and never reach the apiserver. Deny-by-default as
    // below: only a registered `draft` entry runs here, and its handler checks the held draft's Builder.
    const draftSpec = DRAFT_VERB_REGISTRY[proposal.verb]
    if (draftSpec?.sideEffect === 'draft') {
      if (!draftSpec.argSchema(proposal)) {
        return refused(proposal.verb)
      }
      return (await draftSpec.apply(proposal, { frontendNamespace, handleAction, routePatterns, snowplowBaseUrl, ...(readAttachedSpec ? { readAttachedSpec } : {}) }))
        ?? refused(proposal.verb)
    }

    // Deny-by-default via the DATA in READONLY_VERB_REGISTRY: a verb absent from the
    // registry — OR any entry declaring sideEffect:'write' — returns null (denied) and
    // never reaches a dispatch. Only a registered `read` verb whose argSchema matches is
    // compiled + driven through the same real dispatcher a hand-clicked control uses.
    const spec = READONLY_VERB_REGISTRY[proposal.verb]
    if (!spec || spec.sideEffect !== 'read' || !spec.argSchema(proposal)) {
      return refused(proposal.verb)
    }
    // A verb's own handler also returns null when IT cannot act — a runAction whose target control
    // is not mounted, a navigate to an unregistered route. Same silence, same answer.
    // The sandbox writer carries THIS turn's origin, so a preview's draft write is audited as the
    // agent's, like previewPage v2's.
    const sandboxWriter = sandboxNamespace
      ? { handleActionSet: (ops: Parameters<typeof handleActionSet>[0], options?: SetDispatchOptions) => handleActionSet(ops, origin, options), sandboxNamespace }
      : undefined
    return (await spec.apply(proposal, { blueprintsNamespace, currentRoutePatterns, frontendNamespace, handleAction, renderBaseUrl, routePatterns, snowplowBaseUrl, ...(sandboxWriter ? { sandboxWriter } : {}) }))
      ?? refused(proposal.verb)
  }, [afterPreviewApply, beforePreviewApply, blueprintsNamespace, frontendNamespace, onAgentDraftProposal, handleAction, handleActionSet, previewPageSession, queryClient, readAttachedSpec, renderBaseUrl, routePatterns, currentRoutePatterns, sandboxNamespace, snowplowBaseUrl])

  // A page's record stored after its preview was applied (an agent's page): the preview belongs to it then.
  useEffect(() => (sandboxNamespace
    ? onRecordStored(() => { void ownAppliedPreview({ handleActionSet: (ops, options) => handleActionSet(ops, undefined, options), sandboxNamespace, session: previewPageSession }) })
    : undefined), [handleActionSet, previewPageSession, sandboxNamespace])

  // A discarded draft's live render goes with it: the teardown session taken unconditionally.
  const discardSandbox = useCallback(async (): Promise<void> => {
    if (!sandboxNamespace) {
      return
    }
    await discardPreviewSandbox({
      handleActionSet: (ops, options) => handleActionSet(ops, undefined, options),
      sandboxNamespace,
      session: previewPageSession,
      sessionId: 'unattributed',
    })
  }, [handleActionSet, previewPageSession, sandboxNamespace])

  // A person's Preview in the Blueprint Builder writes its draft chart through the same fabric,
  // with no agent origin: the audit record names the human.
  const sandboxWriter = useMemo(() => (sandboxNamespace
    ? { handleActionSet: (ops: Parameters<typeof handleActionSet>[0], options?: SetDispatchOptions) => handleActionSet(ops, undefined, options), sandboxNamespace }
    : undefined), [handleActionSet, sandboxNamespace])

  return { apply, discardSandbox, sandboxWriter }
}
