/**
 * The provider's held-draft write paths, in one place.
 *
 * A surface that authors — the preview drawer's Files tab, the portal builder's tree — holds neither
 * the draft nor the publish gate. Both live here, in the provider. So each surface emits on a
 * window CustomEvent and this hook is the single subscriber that turns those into store writes.
 *
 * WHY TWO BUSES AND NOT ONE WITH A FLAG. An edit means "new bytes for a file you already hold" and
 * resolves a DISPLAYED repo path back to the held key (a page is held under a bare identity token,
 * not the routed path the user sees). An add has neither property: no held key to resolve, no
 * previous content. One event with a discriminator would be a handler whose two arms share nothing,
 * and would let an add that should have been refused fall through the edit path.
 *
 * WHY `addFile` RATHER THAN RELAXING `updateFile`. updateFile refuses an unknown path — "only
 * previewed files can be edited" — and that refusal is load-bearing: it stops an edit inventing a
 * path the preview never validated and smuggling it into the publish set. Making it upsert would
 * delete that guarantee for every existing caller to serve one new one.
 *
 * THE GATE CONTRACT IS THE SAME ON BOTH. A successful write re-arms the preview gate for the held
 * draft's identity; a refused one arms nothing, so publishing stays deny-by-default. The bytes that
 * publish are the bytes a human produced — neither path round-trips the model.
 */
import { useCallback, useEffect, useRef } from 'react'

import { findBuilderOf } from '../../builders/builderRegistry'
import { draftKindOf } from '../../builders/draftKinds'
import { renderEnglishAll } from '../../pages/ControllerBuilder/diagnostic'

import { createBlueprintDraftStore, type BlueprintDraftStore, type DraftChangeListener } from './blueprintDraftStore'
import type { BlueprintGate } from './blueprintGate'
import { clearComposeRefusals } from './composeRequest'
import { draftHistory } from './draftHistory'
import { heldKeyForDisplayedPath, pageDisplayName, pageDraftWidgets } from './pageDraft'
import { emitPreviewApplied } from './previewApplied'
import { buildPagePreviewPayload } from './previewBridge'
import { openAgentikoPreview, setPreviewProblems } from './previewBus'
import { type DraftChangedDetail, emitDraftChanged, onDraftReplayRequest } from './previewDraftChanged'
import { emitDraftClose, onDraftClose } from './previewDraftClose'
import { onDraftReapply } from './previewDraftResume'
import { onDraftStart } from './previewDraftStart'
import { onDraftRedo, onDraftUndo } from './previewDraftUndo'
import { onFileAdd } from './previewFileAdd'
import { onFileEdit } from './previewFileEdit'
import { onFileRemove } from './previewFileRemove'
import { onFilesBatch } from './previewFilesBatch'
import { lintHeldDiagnostics, lintHeldDraft } from './proposedChart'
import { heldDraftIdentity, recordPagePreview } from './publishCompile'

/**
 * How long a burst of writes settles before the sandbox is re-applied. One gesture is several
 * emissions — a container drop adds a file and rewrites its parent — so this is the window that
 * turns a drag into one apply instead of three.
 */
const REAPPLY_DEBOUNCE_MS = 700

/**
 * The held draft as the broadcast carries it — ONE definition for both emitters (the store's
 * change listener in the provider, and the replay below), so the two cannot come to disagree about
 * what a surface is told. `kind` lets a page surface park a chart; `problems` is the chart lint —
 * of EITHER kind, because a page draft is a page-set chart and publishes as one — so a hand edit
 * that would wedge a CompositionDefinition is visible instead of silent.
 */
export const heldDraftDetail = (
  held: ReturnType<BlueprintDraftStore['get']>,
  isArmed?: (identity: string | null) => boolean,
): DraftChangedDetail => {
  const diagnostics = held ? lintHeldDiagnostics(held.files, held.kind) : []
  return {
    files: held?.files ?? {},
    kind: held?.kind ?? null,
    problems: renderEnglishAll(diagnostics),
    ...(diagnostics.length ? { problemDiagnostics: diagnostics } : {}),
    ...(isArmed ? { previewed: held ? isArmed(heldDraftIdentity(held)) : false } : {}),
  }
}

/**
 * The provider's store, wired to the broadcast. A factory rather than an inline lambda in the
 * provider so the one line every surface depends on — a store change IS a draft-changed event,
 * carrying kind and problems — is something a test can hold, not an implementation detail of a
 * component too large to mount.
 *
 * AN ARMING BELONGS TO THE DRAFT THAT EARNED IT. The gate is keyed by name, so when the held draft
 * becomes a DIFFERENT one — replaced by another proposal, renamed in Chart.yaml, discarded — the
 * old name's arming is forgotten here, once, for every path. Otherwise it outlived its draft, and
 * the next draft to reuse the name started out armed without ever rendering.
 *
 * Side-effect free at construction: the provider builds this in a useState initializer, which
 * StrictMode runs twice. The gate's own announcements are wired by useDraftFileBuses, in an effect.
 */
export const createBroadcastingDraftStore = (
  gate?: Pick<BlueprintGate, 'forget' | 'isArmed'>,
  /**
   * Also told of every change — the draft-record autosave (useDraftAutosave). Here, at the store's
   * one listener, rather than on the window broadcast: the broadcast also fires for replays and gate
   * changes, where the tree did not move, and a record save is only owed when it did.
   */
  onHeldChange?: DraftChangeListener,
): BlueprintDraftStore => {
  const isArmed = gate ? (identity: string | null) => gate.isArmed(identity) : undefined
  let heldIdentity: string | null = null
  return createBlueprintDraftStore((held) => {
    const identity = heldDraftIdentity(held)
    if (heldIdentity !== null && heldIdentity !== identity) {
      gate?.forget(heldIdentity)
    }
    heldIdentity = identity
    emitDraftChanged(heldDraftDetail(held, isArmed))
    onHeldChange?.(held)
  })
}

/** The slice of the preview gate this hook needs — narrowed so tests need not build a whole gate. */
interface PreviewGateLike {
  // Matches BlueprintGate exactly, `undefined` included. A narrower parameter type is NOT a
  // narrower function: one accepting only `string | null` cannot stand in where the real gate is
  // expected, which is how this drifted into rejecting the very gate it describes.
  recordPreview: (identity: string | null | undefined) => void
  /** Optional so a gate without it still fits; absent, a lint failure only withholds the re-arm. */
  forget?: (identity: string | null | undefined) => void
  /** Optional: absent, a replay carries no `previewed` (unknown) rather than a guess. */
  isArmed?: (identity: string | null | undefined) => boolean
  /** Optional: absent, only a store change announces the draft. Returns the unsubscribe fn. */
  subscribe?: (listener: () => void) => () => void
}

export const useDraftFileBuses = (
  store: BlueprintDraftStore,
  gate: PreviewGateLike,
  identityOf: (held: ReturnType<BlueprintDraftStore['get']>) => string | null,
  /**
   * Apply a freshly started draft to the preview sandbox and open it live — the host's own
   * `previewPage`. Optional: absent, a started draft opens source-only, as it always did.
   */
  previewLive?: (widgets: Record<string, unknown>[], title: string) => Promise<unknown>,
  /**
   * Delete whatever live preview is applied in the sandbox — the host's teardown session, taken
   * unconditionally. A discard's, and only a discard's: the surfaces' own closes are epoch-guarded
   * and reach only the render THEY adopted, which a builder that mounted late never had.
   */
  discardLive?: () => Promise<unknown>,
): void => {
  /*
   * RE-APPLY: what makes "Rendered (live)" actually live.
   *
   * The sandbox was seeded ONCE — `previewPage` on draft start — and never again. Every later
   * change went through the three handlers below, each of which updates the held store, pushes an
   * undo step and re-arms the publish gate, and NONE of which told the sandbox anything. Measured
   * on a live cluster: after dragging a Row onto the canvas and binding a Table to a RESTAction,
   * the sandbox held exactly the two objects the draft started with. The Row was in the tree, in
   * the files and in the publish set, and absent from the thing labelled "Rendered (live)"; the
   * RESTAction and the Table answered 404. The preview was not stale by a little — it was a
   * snapshot of a draft that no longer existed, and nothing anywhere said so.
   *
   * DEBOUNCED, because one gesture is several writes. A container drop adds a file AND rewrites its
   * parent; a bind adds two files and edits a third. Applying per-emission would fire three sandbox
   * sweeps for one drag, each tearing down and recreating the same names, and the last one would
   * race the first. One apply per settled burst is both correct and cheaper.
   *
   * THE SAME VERB, not a second implementation: `previewLive` is the host's own `previewPage`, with
   * its sweep, its ≤10-op chunking and its safety kernel. Absent (unit tests, a non-UI caller) this
   * is inert and the hook behaves exactly as it did.
   */
  const replayTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Read through refs so the runner below can be created ONCE and still see the current props. A
  // runner rebuilt on every render would make the in-flight flags below meaningless: each new
  // closure would carry its own idea of whether an apply was already running.
  const liveRef = useRef(previewLive)
  liveRef.current = previewLive
  const discardLiveRef = useRef(discardLive)
  discardLiveRef.current = discardLive
  /** A discard's sandbox teardown is waiting for the apply loop — see runApply. */
  const discardQueued = useRef(false)
  const storeRef = useRef(store)
  storeRef.current = store
  /** An apply is between its sweep and its last POST. Nothing else may apply in that window. */
  const inFlight = useRef(false)
  /** Something changed while an apply was running — drain it when that one lands. */
  const pending = useRef(false)
  /** How many held drafts were discarded — an apply that sees this move under it was for a dead one. */
  const discards = useRef(0)

  /*
   * ONE APPLY AT A TIME, and the reason is the 409 this replaced.
   *
   * An apply is not atomic: it DELETEs every name it is about to write (the sweep), then POSTs
   * them. The sweep exists because the sandbox uses the draft's real names — `page-<slug>`,
   * `platform-alerts` — since the preview has to render the same object graph that will be
   * published, wired by the same names. Two applies overlapping interleave into
   * sweep(A) POST(A) sweep(B) POST(B) at best, and sweep(B) POST(A) POST(B) at worst: B's create
   * then hits A's object and the apiserver answers 409 "already exists". Measured on a live
   * cluster, every recorded session produced exactly one:
   *
   *   Flex/page-proof-d: flexes.widgets.templates.krateo.io "page-proof-d" already exists
   *
   * That apply is abandoned and rolled back, and its drawer falls back to source-only — the live
   * render disappears until the next apply happens to succeed. It self-heals, which is precisely
   * what made it easy to miss.
   *
   * This was not possible before the re-apply existed: there was exactly ONE apply per session, at
   * draft start. It is a defect of this file, not of the apply path.
   *
   * DRAINED, NOT QUEUED. A request that arrives mid-flight sets a flag rather than joining a queue,
   * and the loop below re-reads the HELD DRAFT when it comes round. Ten edits during one apply
   * therefore cost one more apply of the final state, not ten applies of ten intermediate states —
   * and the sandbox never renders a shape the author has already moved past.
   */
  const runApply = useCallback(async (explicit?: { title: string; widgets: Record<string, unknown>[] }) => {
    const live = liveRef.current
    if (!live) {
      return
    }
    if (inFlight.current) {
      pending.current = true

      return
    }
    inFlight.current = true
    try {
      let job = explicit
      do {
        pending.current = false
        // A DISCARD'S TEARDOWN IS A STEP OF THIS LOOP, not a request fired beside it: its DELETEs
        // and an apply's POSTs reuse the same names, so letting them overlap is the 409 (or worse, a
        // create deleted after it landed) that serialising exists to prevent.
        if (discardQueued.current) {
          discardQueued.current = false
          // eslint-disable-next-line no-await-in-loop
          await discardLiveRef.current?.()
        }
        if (!job) {
          // A PAGE draft only: a chart's templates are not widget CRs, and re-applying one "as a
          // page" produced a preview that the drawer deferred to the builder as if it were one.
          const held = storeRef.current.get()
          const widgets = held?.kind === 'page' ? pageDraftWidgets(held.files) : []
          job = widgets.length && held ? { title: pageDisplayName(held.files), widgets } : undefined
        }
        if (!job) {
          // Not `break`: a discard can arrive while THIS pass awaited its teardown, and its own
          // teardown must still run. The loop condition decides whether anything is left.
          continue
        }
        const discardsBefore = discards.current
        try {
          // Serialising IS the point: the next apply must not start until this one's POSTs have
          // landed, or its sweep races them.
          // eslint-disable-next-line no-await-in-loop
          await live(job.widgets, job.title)
        } catch {
          // Failures are the apply path's to report — it already turns one into a visible chip.
          // A failed pass ends THAT pass, not the loop: a discard queued behind it still owes the
          // sandbox its teardown, and nothing else would run it.
          job = undefined
          continue
        }
        // DISCARDED WHILE ON THE WIRE. The apply re-created the sandbox objects and opened a live
        // render of a draft the person has just thrown away. Its objects go by the teardown the
        // discard queued (next pass — `pending` is set); its render goes by saying the discard
        // again, so each surface drops what it adopted. Said only while nothing new is held: a
        // draft started since is not answerable for this one, and would be discarded by it.
        if (discards.current !== discardsBefore) {
          if (!storeRef.current.get()) {
            emitDraftClose()
          }
          job = undefined
          continue
        }
        // The announcement is what makes the RENDER follow: the apply changed what the sandbox
        // serves, and the pane's query is keyed on a URL that did not change. See previewApplied.
        emitPreviewApplied()
        job = undefined
      } while (pending.current || discardQueued.current)
    } catch {
      // Belt and braces: a failed apply is caught per pass above. What must NOT happen here is an
      // unhandled rejection taking the builder down with it.
    } finally {
      // The lint reads these as a possible interleaving. They cannot interleave: this ref IS the
      // mutex, JS runs one task at a time, and the only writer is this function — which is exactly
      // why the flag was added. Clearing it anywhere but `finally` would strand every later apply
      // behind a failed one.
      // eslint-disable-next-line require-atomic-updates
      inFlight.current = false
      pending.current = false
    }
  }, [])

  const scheduleReapply = useCallback(() => {
    if (!liveRef.current) {
      return
    }
    if (replayTimer.current) {
      clearTimeout(replayTimer.current)
    }
    replayTimer.current = setTimeout(() => {
      replayTimer.current = null
      void runApply()
    }, REAPPLY_DEBOUNCE_MS)
  }, [runApply])

  // Cancel in flight on unmount: a timer that fires after the builder is gone would apply a draft
  // nobody is looking at, into a sandbox the close path may already have torn down.
  useEffect(() => () => {
    if (replayTimer.current) {
      clearTimeout(replayTimer.current)
    }
  }, [])
  /*
   * RE-ARM, OR DISARM. Every accepted write re-armed the gate for the draft's identity — right for
   * a page, whose edits are ajv-verdicted in the drawer, and a live hole for a blueprint: a hand
   * edit to values.schema.json that introduces a populated object default (core-provider#46) has no
   * verdict anywhere, so the gate re-armed and the chart was publishable, and it wedges its
   * CompositionDefinition at Ready=False on registration. Reachable today through the drawer's
   * Files tab, before any blueprint builder exists.
   *
   * So every draft is linted on every write — a page too: it publishes as a page-set chart, with a
   * Chart.yaml and a values.schema.json a hand edit can break exactly as it can a blueprint's.
   * Clean: re-arm as before. Dirty: FORGET the identity — not merely skip the re-arm, because the
   * name did not change and stays armed from its last clean preview. The problems ride the draft
   * broadcast, so a surface can say why.
   *
   * A BLUEPRINT IS RENDER-GATED, NOT LINT-GATED (2026-09-25). Any write to a held chart
   * forgets its arming, clean or not: the lint cannot see a template that fails `helm template`, a
   * renamed chart that was never rendered, or a gate that no longer matches its descriptor. Only a
   * render re-arms it — the person's Preview or the agent's previewBlueprint — so what publishes is
   * what was last rendered. A page stays lint-gated: its edits are ajv-verdicted where they are made.
   *
   * BY PREVIEW MODE (T3, frontend#409): "render-gated" is every draft whose Builder previews by a
   * render (`preview.mode: render` — the blueprint, the controller), not the blueprint by name.
   */
  const rearm = useCallback(() => {
    const held = store.get()
    const identity = identityOf(held)
    if (held && (findBuilderOf(held.kind)?.preview.mode === 'render' || lintHeldDraft(held.files, held.kind).length > 0)) {
      gate.forget?.(identity)
      return
    }
    gate.recordPreview(identity)
  }, [gate, identityOf, store])

  // EDIT: an accepted per-file edit from a Files tab.
  //
  // updateDisplayedFile, not updateFile: the surface shows a page at its repo DESTINATION while the
  // draft holds it under a bare token, and updateFile matches on the held key — so the raw
  // displayed path would refuse every page edit, silently (a refused edit just leaves the bytes).
  //
  // ANSWERED EITHER WAY. The surface that made the edit shows it as held only when this says so;
  // a refusal carries the store's reason (the byte cap, a path not held), shown where it was typed.
  useEffect(() => onFileEdit(({ content, expect, kind, path }, respond) => {
    // An edit made in a preview of the OTHER kind is not an edit of this draft — Chart.yaml and
    // values.schema.json exist in both, so the path alone would have accepted it.
    const heldKind = store.get()?.kind
    if (kind && kind !== heldKind) {
      respond({ error: heldKind ? `the open draft is ${draftKindOf(heldKind).nouns.artifact}, not the one this preview shows` : 'no draft is held', ok: false })
      return
    }
    // Captured BEFORE the call and pushed only if it was accepted: a refused or over-cap edit
    // leaves the tree exactly as it was, and a snapshot for one would make Undo consume a step
    // without changing anything — the control would move and the draft would not.
    const before = store.get()
    // Pinned to the bytes it started from, like a batch: moved since, it is refused before the write,
    // so the tree, the gate and the history are left as they were.
    const key = before ? heldKeyForDisplayedPath(path, before) : null
    if (before && expect !== undefined && key !== null && before.files[key] !== expect) {
      respond({ error: `${path} changed since this edit started — nothing was written`, ok: false })
      return
    }
    const result = store.updateDisplayedFile(path, content)
    if (!result.ok) {
      respond({ error: result.error ?? 'the provider did not write the edit', ok: false })
      return
    }
    if (before) { draftHistory.push(before) }
    rearm()
    scheduleReapply()
    // The held bytes, when the store kept different ones (a chart's regenerated graph block), so the
    // surface that made the edit shows what will publish rather than what was typed.
    respond(result.content === undefined || result.content === content ? { ok: true } : { content: result.content, ok: true })
  }), [rearm, scheduleReapply, store])

  // BATCH: one builder gesture that is several files — a placed node is its template AND the
  // rewritten descriptor. The store plans the whole change before it writes any of it, so either
  // every file lands or none does; and it is ONE step of Undo, one re-arm, one answer. The same
  // two refusals as a single edit come first — the other kind's draft, and a plan made from bytes
  // that have since moved — and each leaves the tree, the gate and the history untouched.
  useEffect(() => onFilesBatch(({ add, edit, expect, kind, remove }, respond) => {
    const before = store.get()
    if (!before || kind !== before.kind) {
      respond({ error: before ? `the open draft is ${draftKindOf(before.kind).nouns.artifact}, not the one this preview shows` : 'no draft is held', ok: false })
      return
    }
    for (const [path, bytes] of Object.entries(expect ?? {})) {
      if (!Object.prototype.hasOwnProperty.call(before.files, path) || before.files[path] !== bytes) {
        respond({ error: `${path} changed since this was planned — nothing was written`, ok: false, path })
        return
      }
    }
    const result = store.applyFiles({ add, edit, remove })
    if (!result.ok) {
      respond({ error: result.error ?? 'the provider did not write the change', ok: false, ...(result.path ? { path: result.path } : {}) })
      return
    }
    draftHistory.push(before)
    rearm()
    scheduleReapply()
    respond({ ok: true, paths: [...Object.keys(add ?? {}), ...Object.keys(edit ?? {}), ...(remove ?? [])] })
  }), [rearm, scheduleReapply, store])

  // ADD: a file the builder just authored — a layout container, a new widget.
  useEffect(() => onFileAdd(({ content, path }) => {
    const before = store.get()
    if (store.addFile(path, content).ok) {
      if (before) { draftHistory.push(before) }
      rearm()
      scheduleReapply()
    }
  }), [rearm, scheduleReapply, store])

  // Removal re-arms the gate exactly as an add or an edit does: the draft's identity has changed,
  // and a gate still armed for the previous shape would let a publish commit a set nobody previewed.
  useEffect(() => onFileRemove(({ path }) => {
    const before = store.get()
    if (store.removeFile(path).ok) {
      if (before) { draftHistory.push(before) }
      rearm()
      scheduleReapply()
    }
  }), [rearm, scheduleReapply, store])

  // UNDO: put the whole tree back. `set` rather than a per-file replay, because the step being
  // undone may have added or removed files as well as changed them — a container drop does both.
  //
  // A step of ANOTHER kind is not a step of this draft: the history outlived a switch between
  // builders. Restoring it under the held kind would relabel a page tree as a chart (or back), so
  // the whole history goes — every step below it is older still, and just as foreign.
  useEffect(() => onDraftUndo(() => {
    const previous = draftHistory.pop()
    const held = store.get()
    if (!previous || !held) {
      return
    }
    if (previous.kind !== held.kind) {
      draftHistory.clear()
      return
    }
    // An undo is an edit of the same draft: it keeps its build, and with it its record.
    if (store.set(previous.files, held.kind, held.build).ok) {
      draftHistory.undone(held)
      rearm()
      scheduleReapply()
    }
  }), [rearm, scheduleReapply, store])

  // REDO: the tree the last undo left, whole, under the same two rules as undo.
  useEffect(() => onDraftRedo(() => {
    const next = draftHistory.popUndone()
    const held = store.get()
    if (!next || !held) {
      return
    }
    if (next.kind !== held.kind) {
      draftHistory.clear()
      return
    }
    if (store.set(next.files, held.kind, held.build).ok) {
      draftHistory.redone(held)
      rearm()
      scheduleReapply()
    }
  }), [rearm, scheduleReapply, store])

  // DISCARD: the held draft goes — its files, its gate arming, its undo steps and what the model was
  // told about it. Arming is forgotten BEFORE the clear, while the identity is still readable; a
  // queued re-apply is cancelled, and one already on the wire notices when it lands (runApply).
  useEffect(() => onDraftClose(() => {
    const held = store.get()
    if (!held) {
      return
    }
    discards.current += 1
    gate.forget?.(identityOf(held))
    if (replayTimer.current) {
      clearTimeout(replayTimer.current)
      replayTimer.current = null
    }
    // The sandbox render goes too — through the apply loop, so it cannot race an apply; one already
    // on the wire runs it the moment it lands, which is when there is something to delete.
    discardQueued.current = true
    void runApply()
    draftHistory.clear()
    clearComposeRefusals()
    // The verdicts the model was shown about this draft go with it, or its next turn is spent
    // fixing a page that no longer exists.
    setPreviewProblems(null)
    store.clear()
  }), [gate, identityOf, runApply, store])

  // RE-APPLY, asked for: a resumed draft (useDraftResumeBus) put a tree in the store that no edit
  // produced, so nothing above scheduled its live preview. Through the same loop, so it queues
  // behind an apply already on the wire; `discardPrevious` first takes down the render of the page
  // the resume replaced — the teardown a discard would queue, without the discard.
  useEffect(() => onDraftReapply(({ discardPrevious }) => {
    if (discardPrevious) {
      discardQueued.current = true
    }
    void runApply()
  }), [runApply])

  // REPLAY: a surface that mounted AFTER the draft was seeded missed the store's broadcast, so it
  // asks and we answer on the same bus. Answering with an empty map when nothing is held is
  // deliberate — "no draft" is an answer, and silence leaves that surface waiting forever.
  useEffect(() => onDraftReplayRequest(() => {
    emitDraftChanged(heldDraftDetail(store.get(), gate.isArmed ? (identity) => gate.isArmed?.(identity) ?? false : undefined))
  }), [gate, store])

  // The gate changes on its own — a render arms a draft the store already holds — so it announces
  // too, or "Preview needed" would stay up after the preview that satisfied it. In an effect, not at
  // store construction: StrictMode builds the provider's store twice, and the discarded one would
  // stay subscribed, announcing "nothing held" after every arming change.
  useEffect(() => gate.subscribe?.(() => {
    emitDraftChanged(heldDraftDetail(store.get(), gate.isArmed ? (identity) => gate.isArmed?.(identity) ?? false : undefined))
  }), [gate, store])

  // START: a person creating a draft, rather than an agent proposing one.
  //
  // Through `recordPagePreview` — the SAME entry point a proposed page takes — so the two are
  // indistinguishable downstream and the publish rules cannot come to disagree about which is
  // which. It serializes the CRs into the held map and arms the gate; the preview event then makes
  // every surface show it exactly as it shows a proposal.
  //
  // REFUSED while a draft is held. Seeding over one would discard unpublished work with no way
  // back, and the surfaces already offer a close that tears the current draft down deliberately.
  useEffect(() => onDraftStart(({ title, widgets }) => {
    if (store.get()) {
      return
    }
    // A new page is not answerable for the last one's refusals: "page-x cannot hold a cards" is
    // about a draft that no longer exists, and carrying it forward would have the model correcting
    // a problem this page does not have.
    clearComposeRefusals()
    // A snapshot restored into a DIFFERENT page would be a worse data loss than the one undo fixes.
    draftHistory.clear()
    recordPagePreview(widgets, store, gate)

    // AND THEN THE SAME LIVE PREVIEW A PROPOSAL GETS.
    //
    // The comment above says this path takes "the SAME entry point a proposed page takes", and in
    // one sense it did — `recordPagePreview` is shared. But a PROPOSED page also goes through
    // `previewPage`, which applies the drafts to the sandbox and hands the drawer a `liveEndpoint`;
    // a hand-started one stopped at the held bytes. So the two were not indistinguishable at all:
    // the agent's page rendered, and the person's showed YAML.
    //
    // That asymmetry got worse the moment drag & drop became the ONLY way to build a portal page
    // (portal#237). The path we made primary was the one without a live preview, and the path we
    // de-emphasised was the one that rendered.
    //
    // `previewLive` is the host's own `previewPage` apply — the identical verb, deps and safety
    // kernel, not a second implementation. It is OPTIONAL: with no host wired (unit tests, a
    // non-UI caller) this falls back to the source-only payload exactly as before, so nothing
    // that worked without a sandbox starts depending on one.
    if (previewLive) {
      // THROUGH THE SAME GATE. The start apply is an apply: a drag a moment later must queue behind
      // it rather than sweep underneath it.
      void runApply({ title, widgets })

      return
    }
    openAgentikoPreview({ ...buildPagePreviewPayload(widgets), caption: undefined, title })
  }), [gate, previewLive, runApply, store])
}
