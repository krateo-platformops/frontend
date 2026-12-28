import type { FormSubmitInteraction } from '../otel/interactions'
import type { ResourcesRefs, Widget } from '../types/Widget'
import type { SecretPath } from '../utils/secretFields'

import type { ChangedRuntime } from './actionChangedWrite'
import type { ActionFailure } from './actionFailure'
import type { WriteOrigin } from './provenance'
import type { RefusalCause } from './refusalCauses'

/** Per-invocation data for an action (the widget instance it fires from). */
export interface ActionRuntime {
  resourcesRefs: ResourcesRefs
  /**
   * X2 — ids the RBAC filter removed from `resourcesRefs.items`, exactly as
   * `WidgetProps.deniedRefIds` carries them for rendering. Without it this path cannot tell a
   * DENIED ref from a TYPO'D one: the filter has already made them byte-identical, both simply
   * absent. WidgetRenderer got the distinction; the action path did not, so every denial was
   * reported as a broken widget definition — blaming the author for the viewer's permissions.
   */
  deniedRefIds?: string[]
  customPayload?: Record<string, unknown>
  // The firing control is `danger` (Button, rowAction): its confirmation dialog's OK goes danger too.
  triggerDanger?: boolean
  /**
   * The submitting form's SECRET fields (`format: password` / `writeOnly`), as paths into
   * `customPayload`. They are never sent to `/jq` — see buildPayload and utils/secretJq.ts.
   */
  secretPaths?: readonly SecretPath[]
  widget?: Widget
  /** W0-3 origin tag: who initiated the write. Absent = a hand-clicked control ({actor:'human'});
   * the Agentiko bridge sets actor:'agent' + the session/prompt context it holds. */
  origin?: WriteOrigin
  /**
   * X5 — the SLO interaction this dispatch IS, and the templated route it happened on. Set only by
   * the Form widget (`krateo.form.submit`); absent everywhere else, and absent when no templated
   * route resolved, in which case nothing is measured rather than measured under a wrong route.
   *
   * THE SPAN IS STARTED HERE AND NOT BY THE CALLER, because the contract's boundary is "after
   * validation AND after confirm": the caller cannot see the end of the HITL gate, and a gate the
   * user can leave open for five minutes would dominate every p95 it entered.
   */
  interaction?: FormSubmitInteraction
  /**
   * Set only by the Form widget: handed the causes of a write refused with a 422 Invalid that carries
   * `details.causes`, it answers whether it took the refusal over (showing it on its fields). When it
   * does, the refusal is not also toasted; when it does not, or when this is absent, or when the
   * refusal is anything else, the single error notification is today's, unchanged.
   */
  onRefused?: (causes: RefusalCause[], message?: string) => boolean
  /** Set only by the Form, for a submit: takes over any other failure (not field causes), shown inline, no toast. Absent: today's toast. */
  onFailed?: (failure: ActionFailure) => boolean
  /**
   * Set only by the Form, for a submit: called once the write is accepted, before the host closes or
   * the page moves on, so the Form can stop treating what it holds as unsaved (leaving is then not asked about).
   */
  onSucceeded?: () => void
  /**
   * Set only by a Form that edits an object: what it was opened with, so a PATCH of the whole form is sent as only the
   * fields the person changed (actionChangedWrite.ts). Absent: the body is what the action builds, as always.
   */
  changed?: ChangedRuntime
  /**
   * Set only when a widget REOPENS an action after a step-up the cluster itself asked for (a 403 the portal's
   * list did not foresee): the level whose credential this one request must carry even though the list does
   * not name the write. Absent everywhere else.
   */
  stepUpAcr?: string
  /** This run is the one repeat after the platform asked for a step-up that nothing could reopen (actionStepUp.ts). */
  askedAgain?: boolean
}
