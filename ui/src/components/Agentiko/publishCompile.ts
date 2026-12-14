/**
 * The publish-compile pipeline, factored OUT of AgentikoProvider.finalize — the pure steps that
 * turn an op set into ready-to-dispatch ops (or a denial). Two shapes:
 *   - compileClaimPublish — every builder's publish: ONE host-built BuilderPublish claim, gated on
 *                           preview-before-publish, then the authorship stamp.
 *   - compilePublishOps   — a MODEL-emitted applyResourceSet (a RestDefinition apply, a register
 *                           CompositionDefinition): both preview gates, the $oasAttachment
 *                           substitution, then the authorship stamp.
 * Plus the held-draft identity helpers the finalize branches share. No React, no network.
 */

import { isGitWriteTarget, isRestDefinitionTarget, RESTDEFINITION_WRITE_DENIAL, type ApplyResourceSetOp } from './applyResourceSet'
import { stampAuthorship, type AuthorshipOrigin } from './authorship'
import { draftDisplayName, lintBlueprintDraft } from './blueprintDraft'
import { opsCarryFileContentToken, type BlueprintDraftHeld, type BlueprintDraftStore } from './blueprintDraftStore'
import type { BlueprintGate } from './blueprintGate'
import type { PublishStatusClaim } from './builderPublishStatus'
import { draftHistory } from './draftHistory'
import { substituteOasAttachment, type OasAttachment } from './oasAttachment'
import { isPageDraft, pageDisplayName, pageDraftFiles } from './pageDraft'
import { parseProposedChart } from './proposedChart'

/** A preview-gate verdict shape (the blueprint gate's). */
export type GateVerdict = { allowed: true } | { allowed: false; reason: string }

/** The compiled publish set, or the first denial reason (nothing dispatched). */
export interface PublishCompileResult {
  denial: string | null
  /** The person said no at the destination step: a refusal of the PERSON, nothing for the agent to correct. */
  cancelled?: true
  ops: ApplyResourceSetOp[] | null
  /** SCM-agnostic claim publishes only: the LocalResources to watch post-apply (set by buildClaimPublish). */
  claim?: PublishStatusClaim
}

/**
 * The model-emitted applyResourceSet compile pipeline. Order: the RestDefinition refusal, the preview
 * gate, the git-write and $fileContent
 * refusal, the $oasAttachment substitution (held bytes replace the token), then the host authorship
 * stamp. Any failure short-circuits to a denial with NO compiled ops.
 */
export const compilePublishOps = (
  ops: readonly ApplyResourceSetOp[] | undefined,
  blueprintVerdict: GateVerdict,
  oasAttachment: OasAttachment | null,
  origin: AuthorshipOrigin,
): PublishCompileResult => {
  // Refused by name before any gate: a RestDefinition is authored in the Controller Builder and
  // published as a chart, never written live (frontend#429). The apply-set kernel refuses it too.
  if ((ops ?? []).some((op) => isRestDefinitionTarget(op?.gvr))) {
    return { denial: RESTDEFINITION_WRITE_DENIAL, ops: null }
  }
  if (!blueprintVerdict.allowed) {
    return { denial: blueprintVerdict.reason, ops: null }
  }
  // Refused HERE, by name, and not only by the apply-set kernel: the kernel's refusal is a silent
  // null — no chip, nothing the model can read — so a hand-written git-write set would just vanish.
  if ((ops ?? []).some((op) => isGitWriteTarget(op.gvr))) {
    return { denial: 'denied — Agentiko does not write gitrefs / repocontents / pullrequests: publish a chart, page or API mapping with publishBlueprint / publishPage / publishRestDef, which commit the held files through one BuilderPublish claim.', ops: null }
  }
  // `$fileContent` was substituted into the RepoContent payloads of the legacy GitHub publish, which
  // is gone. Nothing substitutes it now, so a set carrying it would write the literal token into an
  // object: refuse it, and say where charts and pages are published from.
  if (opsCarryFileContentToken(ops ?? [])) {
    return { denial: 'denied — "$fileContent" is not substituted any more: publish a chart or page with publishBlueprint / publishPage, which commit the held files through one BuilderPublish claim.', ops: null }
  }
  const oasCompiled = substituteOasAttachment(ops ?? [], oasAttachment)
  if (!oasCompiled.ok) {
    return { denial: oasCompiled.error, ops: null }
  }
  return { denial: null, ops: stampAuthorship(oasCompiled.ops, origin) }
}

/**
 * The publish-compile step every builder uses. The op set is a SINGLE BuilderPublish claim carrying
 * the held files verbatim — no token to substitute (the composition splits each path into fileName +
 * toRepo.path and git-provider commits the bytes). A preview gate enforces preview-before-publish
 * (blueprintGate, armed on the claim's `builderpublishes` resource, for every builder's held draft), then the authorship stamp lands on the claim envelope.
 */
export const compileClaimPublish = (
  ops: ApplyResourceSetOp[],
  verdict: GateVerdict,
  origin: AuthorshipOrigin,
): PublishCompileResult => {
  if (!verdict.allowed) {
    return { denial: verdict.reason, ops: null }
  }
  return { denial: null, ops: stampAuthorship(ops, origin) }
}

/** The held draft's preview-gate identity: a page draft (no Chart.yaml) is keyed by its page slug,
 * a blueprint by its Chart.yaml name. One shared store+gate serve both (FE-P2 reuses FE-BP1/BP2). */
export const heldDraftIdentity = (held: BlueprintDraftHeld | null): string | null => {
  if (!held) {
    return null
  }
  return isPageDraft(held) ? pageDisplayName(held.files) : draftDisplayName(held.files)
}

/**
 * A proposal that REPLACES the held draft with a different one takes the undo history with it. A
 * step recorded against page-a, restored into page-b, would be the silent data loss undo exists to
 * prevent. A re-preview of the SAME draft keeps it: undoing back past the agent's own revision is
 * what the history is for.
 *
 * Replacing NOTHING counts as different. The history is module state and the store is the
 * provider's, so a provider remount (each nav-route registration did, until frontend 1.8.75) empties the
 * store and keeps the steps — which belong to no draft at all.
 */
const forgetOtherDraftsHistory = (replaced: string | null, held: BlueprintDraftHeld): void => {
  if (replaced !== heldDraftIdentity(held)) {
    draftHistory.clear()
  }
}

/**
 * Did a previewBlueprint chip come from an ACTUAL render? Arming requires a positive signal: an
 * unconfigured render service, a refused or malformed proposal and a lint-rejected draft all return a
 * chip without `previewFailed`, and used to arm a chart that was never rendered.
 */
export const blueprintChipRendered = (chip: { rendered?: boolean }): boolean => chip.rendered === true

/**
 * FE-BP1/BP2, moved out of the provider so a preview a PERSON starts from the builder arms the
 * same gate a proposed one does. Holds the previewed tree (published bytes == previewed bytes) and
 * arms the blueprint gate for its Chart.yaml name — only when the draft is lint-clean AND the
 * render succeeded. `previewFailed` is the half the lint cannot see: a chart that fails
 * `helm template` is lint-clean, and used to be publishable with the drawer showing the error the
 * whole time. A remote-chart preview (no rawTemplates) holds nothing: there is no authored tree.
 * Returns whether the draft was held and the gate armed.
 */
export const recordBlueprintPreview = (
  rawTemplates: Record<string, string> | undefined,
  previewFailed: boolean,
  store: BlueprintDraftStore,
  gate: Pick<BlueprintGate, 'recordPreview'>,
  /** The build the tree is held under (BlueprintDraftHeld.build), which names its own draft record. */
  build?: string,
): boolean => {
  // The tree the handler RENDERED — de-fenced, exactly as the preview parsed it — not the raw
  // proposal bytes. Linting the raw bytes refused a draft whose one file the model had wrapped in a
  // code fence, while the drawer, which read the de-fenced tree, showed it as the held draft: its
  // Files tab then wrote by path into whatever WAS held.
  const tree = parseProposedChart(rawTemplates)
  // Linted as the blueprint it is about to be held as (store.set below) — the kind is not in the files.
  if (!tree || previewFailed || lintBlueprintDraft(tree, 'blueprint').length > 0) {
    return false
  }
  const replaced = heldDraftIdentity(store.get())
  const draft = store.set(tree, 'blueprint', build)
  if (!draft.ok) {
    return false
  }
  forgetOtherDraftsHistory(replaced, draft.held)
  gate.recordPreview(draftDisplayName(draft.held.files))
  return true
}

/** FE-P2: hold an APPLIED previewPage's widget CRs as a {slug: yaml} page draft and arm the SHARED
 * preview gate for the page's identity — so a page publish is allowed ONLY after the SAME page was
 * previewed this thread (published bytes == previewed bytes). No-op on CRs that can't be serialized. */
export const recordPagePreview = (
  widgets: unknown[] | undefined,
  store: BlueprintDraftStore,
  // Structurally narrowed to the ONE method this uses, so a caller holding a narrowed gate — the
  // draft-bus hook does, deliberately, so its tests need not build a whole gate — can seed a draft
  // through the same entry point a proposed page uses instead of reimplementing it.
  gate: Pick<BlueprintGate, 'recordPreview'>,
  /** The build the page is held under (BlueprintDraftHeld.build), which names its own draft record. */
  build?: string,
): void => {
  const pageFiles = pageDraftFiles(widgets ?? [])
  if (!pageFiles) {
    return
  }
  const replaced = heldDraftIdentity(store.get())
  const draft = store.set(pageFiles, 'page', build)
  if (draft.ok) {
    forgetOtherDraftsHistory(replaced, draft.held)
    gate.recordPreview(pageDisplayName(draft.held.files))
  }
}
