/**
 * A chart tree Agentiko PROPOSES, taken in the way the builder holds one: the inline-args guard
 * and de-fencing (parseRawTemplates, which also regenerates the graph block), then every node's
 * gate regenerated from the descriptor (regenerateGates). One function for both places a proposed
 * tree enters — the preview that renders it and the record that holds it — so the bytes rendered
 * are the bytes held.
 *
 * WHY HERE, not in blueprintDraft: the gate kernel lives with the builder's other kernels, and
 * planPlace already imports blueprintDraft; calling it from there would close an import cycle.
 */
import { builderOf } from '../../builders/builderRegistry'
import { ARCHITECTURE_TEMPLATE_PATH } from '../../pages/BlueprintBuilder/architecture'
import { gateDrift, regenerateGates } from '../../pages/BlueprintBuilder/planEdge'
import { lintControllerDiagnostics } from '../../pages/ControllerBuilder/controllerChart'
import { type Diagnostic, renderEnglishAll, verbatim } from '../../pages/ControllerBuilder/diagnostic'

import { CHART_YAML_PATH, chartYamlName, lintBlueprintDraft, parseRawTemplates } from './blueprintDraft'
import type { DraftKind } from './blueprintDraftStore'
import { lockedFor, publishedLocks } from './publishedLocks'

export const parseProposedChart = (value: unknown): Record<string, string> | null => {
  const tree = parseRawTemplates(value)
  return tree ? regenerateGates(tree) : null
}

/**
 * The lints a Builder may name (`spec.lint`; pluginRegistry's check table lists the same names).
 * `chart-lint` is the builder's rules (lintBlueprintDraft); `gate-drift` is one problem per template
 * whose gate has drifted from the descriptor (gateDrift). A drifted gate renders a different order
 * than the graph shows, so it refuses Preview and Publish like any other lint problem until the
 * gates are regenerated. `restdef-validate` is the controller's (lintControllerDraft): the OpenAPI
 * document reads, no verb conflict is left unsettled, and T7's validator passes every RestDefinition.
 */
const LINTS: Record<string, (files: Record<string, string>, kind: DraftKind) => Diagnostic[]> = {
  // The Blueprint Builder's own sentences are still built as strings (their conversion is the next stage); carried whole.
  'chart-lint': (files, kind) => lintBlueprintDraft(files, kind).map(verbatim),
  'gate-drift': (files) => gateDrift(files).map((path) => verbatim(`${path}: its dependency gate does not match ${ARCHITECTURE_TEMPLATE_PATH} — regenerate the gates, or undo the edit that changed it.`)),
  // A published controller's locked fields (publishedLocks) are refused here too, so a hand edit in
  // Chart files cannot publish what the apiserver would reject as an update.
  'restdef-validate': (files, kind) => lintControllerDiagnostics(files, lockedFor(publishedLocks.get(), kind, chartYamlName(files[CHART_YAML_PATH]))),
}

/**
 * The lint for a HELD draft — the person's copy, which Chart files can edit by hand: exactly the
 * lints its Builder names, in `spec.lint` order. A name this build has no lint for is never skipped
 * silently (a check not run would let through a draft its builder meant to stop): it is a problem.
 */
export const lintHeldDiagnostics = (files: Record<string, string>, kind: DraftKind): Diagnostic[] =>
  builderOf(kind).lint.flatMap((name) => (Object.prototype.hasOwnProperty.call(LINTS, name)
    ? LINTS[name](files, kind)
    : [verbatim(`this frontend has no lint named "${name}", so the draft cannot be checked the way its builder asks`)]))

/** The same lint, as the agent and every string reader get it: English, one line each. */
export const lintHeldDraft = (files: Record<string, string>, kind: DraftKind): string[] => renderEnglishAll(lintHeldDiagnostics(files, kind))
