/**
 * The workbenches the builder host mounts, by a Builder's `spec.draftKind` (T4, frontend#410) — see
 * hostTypes.ts for what a workbench is. Deny by default, like pluginRegistry: only an own key
 * resolves, and a draft kind with none is a sentence, never a blank builder.
 */
import type { DraftKind } from '../../components/Agentiko/blueprintDraftStore'
import { t } from '../../i18n'
import { useBlueprintWorkbench } from '../../pages/BlueprintBuilder/useBlueprintWorkbench'
import { useControllerWorkbench } from '../../pages/ControllerBuilder/useControllerWorkbench'
import { usePageWorkbench } from '../../pages/PageBuilder/usePageWorkbench'

import type { WorkbenchPlugin } from './hostTypes'

// `summary` is a getter: read when a builder opens, so it follows the person's language, not the one at import.
const WORKBENCHES = {
  blueprint: {
    allowAdopt: false,
    description: 'a chart: its resources as a graph, their dependency gates, the states it steps through',
    get summary() { return t('app.builder.workbench.summary-blueprint') },
    useWorkbench: useBlueprintWorkbench,
  },
  controller: {
    allowAdopt: false,
    description: 'a controller: an OpenAPI document mapped to Kinds, one RestDefinition each, and the auth they use',
    get summary() { return t('app.builder.workbench.summary-controller') },
    useWorkbench: useControllerWorkbench,
  },
  page: {
    // `?adopt=` takes over a legacy page set (Unowned drafts); charts have no legacy form.
    allowAdopt: true,
    description: 'a page set: widgets dragged into containers, the RESTActions behind them, the live render',
    get summary() { return t('app.builder.workbench.summary-page') },
    useWorkbench: usePageWorkbench,
  },
} satisfies Partial<Record<DraftKind, WorkbenchPlugin>>

/** The workbench for a draft kind, or a sentence saying this frontend has none. */
export const resolveWorkbench = (draftKind: string): { ok: true; kind: DraftKind; plugin: WorkbenchPlugin } | { ok: false; refusal: string } =>
  (Object.prototype.hasOwnProperty.call(WORKBENCHES, draftKind)
    ? { kind: draftKind as DraftKind, ok: true, plugin: WORKBENCHES[draftKind as keyof typeof WORKBENCHES] }
    : { ok: false, refusal: t('app.builder.workbench.no-workbench', { kind: draftKind, shipped: Object.keys(WORKBENCHES).sort().join(', ') }) })
