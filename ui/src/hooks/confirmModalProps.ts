/**
 * The blast-radius confirm modal — its props built as pure, testable data.
 *
 * This is the ONE HITL gate every mutating write passes through (useHandleActions'
 * `ctx.confirm`, reached by runRest / runRestSet / runRestOps / runRestFanOut). It is
 * split out of the hook so the props — chiefly the raised zIndex — can be unit-tested
 * without rendering the hook, and to keep useHandleActions.ts under its line cap.
 */
import type { ModalFuncProps } from 'antd/es/modal/interface'
import { createElement, Fragment, type ReactElement } from 'react'

import ActionConfirmation from '../components/BlastRadius/ActionConfirmation'
import BlastRadiusConfirm, { VERB_INTENT } from '../components/BlastRadius/BlastRadiusConfirm'
import { OK_REASON_ID, okReasonLine, okReasonOf } from '../components/BlastRadius/okReason'
import TypedNameConfirm from '../components/BlastRadius/TypedNameConfirm'
import { dismissButtonProps } from '../components/DismissButton'
import { t } from '../i18n'
import VerifiedLine from '../stepup/VerifiedLine'
import { LAYER } from '../theme/layers'
import type { RestActionConfirmation } from '../types/Widget'
import type { FilledConfirmation } from '../widgets/Form/confirmationFields'

import type { BlastRadius, BlastRadiusSet } from './blastRadius.types'
import { type TypedName, typedNameMatches } from './typedName'

/**
 * How long a blast-radius confirm may sit unanswered before it DENIES.
 *
 * Deliberately the same five minutes as the Agentiko approval governor
 * (`components/Agentiko/approval.ts`), and deliberately duplicated rather than imported: this
 * hook gates every portal write, human or agent, and must not take a dependency on the
 * Agentiko component tree to do it. If one moves, move the other.
 */
export const CONFIRM_TIMEOUT_MS = 5 * 60 * 1000

/**
 * The blast-radius confirm modal's z-index. It MUST sit above the Agentiko preview
 * Drawer (previewSurface.tsx). Root cause of the "confirm opens BEHIND the preview"
 * bug (item Q): in antd 6 BOTH surfaces default to `token.zIndexPopupBase`
 * (1000) — the persistent, mask-less preview Drawer and the confirm Modal wrapper get
 * the SAME z-index, so DOM source order decides stacking and the always-mounted drawer
 * (rendered by AgentikoProvider) wins, trapping the confirm beneath the `size='large'`
 * panel where the user can neither see nor click it. Raising ONLY the confirm to 1100
 * guarantees it paints above the 1000 drawer regardless of stacking context, for EVERY
 * mutating path (apply via runRest, publish/set via runRestSet, runRestOps, runRestFanOut)
 * — all of which route through the one `ctx.confirm` gate. Kept below the
 * SessionResumeModal's 2000 so nothing else is displaced.
 */
export const ABOVE_PREVIEW_DRAWER_Z_INDEX = LAYER.CONFIRM

/**
 * The blast-radius confirm's z-index, and an alias kept because this gate is not the only
 * one. The reasoning above is about the DRAWER, not about blast radius: ANY modal that can
 * open while the preview is up needs to clear it. Naming the general value separately is
 * what stops the next gate from being written at the default and inheriting this bug — as
 * the publish-destination form (publishTargetForm.tsx) did, which was raised only after a
 * tester photographed it trapped behind the drawer with its buttons unreachable.
 */
export const BLAST_RADIUS_CONFIRM_Z_INDEX = ABOVE_PREVIEW_DRAWER_Z_INDEX

/** Who verified for a gated write and until when (local HH:MM): the dialog's "✓ Verified as … · until …" line. */
export interface VerifiedAs { username: string; until: string }

/**
 * Pure builder for the blast-radius confirm modal's props (the single HITL gate).
 * Extracted so the raised zIndex — the fix that keeps the confirm above the preview
 * Drawer — is unit-testable without rendering the hook. `radius` undefined = the plain
 * "Are you sure?" read-only opt-in; a scalar/set radius renders the structured
 * BlastRadiusConfirm as the body and titles the intent. The Confirm button goes danger
 * for anything irreversible (a DELETE, or a set containing one), and for an action fired by a
 * control that is itself `danger` (`triggerDanger`: a Reject row button opens a dialog whose OK
 * matches the button that opened it).
 *
 * `confirmation` is the rest action's own words (actions.schema.json). With it, the SAME gate takes
 * the action's title, message, optional Alert and OK label, and folds the facts above under a
 * collapsed "What will be sent" (ActionConfirmation); danger, zIndex and width do not change.
 * Without it, every prop is exactly what it was before the field existed. It never opens a second
 * dialog: it is the words of this one.
 *
 * `typed` is the confirmation's typed-name gate (`typeToConfirm`): the dialog shows the input, the OK button
 * is disabled until what was typed matches, and OK does nothing while it does not (a keypress that reaches
 * the handler anyway is still refused).
 */
export const buildConfirmModalProps = (
  radius: BlastRadius | BlastRadiusSet | undefined,
  onOk: () => void,
  onCancel: () => void,
  confirmation?: RestActionConfirmation,
  triggerDanger?: boolean,
  verified?: VerifiedAs,
  typed?: TypedName
): ModalFuncProps => {
  const isSet = radius !== undefined && 'ops' in radius
  const irreversible = radius !== undefined
    && (isSet ? radius.ops.some((op) => op.irreversible) : radius.verb === 'DELETE')
  let title = radius ? t('app.common.confirm-modal.title-write') : t('app.common.confirm-modal.title-default')
  if (isSet) {
    title = t('app.common.confirm-modal.title-set', { count: radius.count })
  }

  // P18: the button names the outcome it confirms. This is the ONE gate every mutating write
  // passes through, on a platform whose premise is that blast radius is visible BEFORE you commit
  // — so a button reading "Confirm" makes the reader carry the verb in their head from the body
  // to the button. VERB_INTENT is the same map the body renders, imported rather than restated so
  // the two cannot drift: the body says "delete", the button says "Confirm delete".
  let okText = t('app.common.confirm-modal.ok')
  if (isSet) {
    okText = t('app.common.confirm-modal.title-set', { count: radius.count })
  } else if (radius) {
    okText = t('app.common.confirm-modal.ok-verb', { verb: VERB_INTENT[radius.verb] })
  }

  let content: ReactElement | undefined = radius ? createElement(BlastRadiusConfirm, { radius }) : undefined
  if (confirmation) {
    // A templated confirmation can arrive without a field the schema requires (widgetDataTemplate
    // output is not validated by the CRD): a missing title or label keeps the gate's own words.
    title = confirmation.title || title
    okText = confirmation.okLabel || okText
    // A choice that could not be read is named by its field, in a line of its own above the chart's note.
    const { uncheckedLine } = confirmation as FilledConfirmation
    const shown = uncheckedLine ? { ...confirmation, note: [uncheckedLine, confirmation.note].filter(Boolean).join(' ') } : confirmation
    content = createElement(ActionConfirmation, { confirmation: shown, radius })
  }

  // A gated write the person has just verified for: the dialog says so, above everything else it shows.
  if (verified) {
    content = createElement(Fragment, null, createElement(VerifiedLine, verified), content)
  }

  let okButtonProps: ModalFuncProps['okButtonProps'] = irreversible || triggerDanger ? { danger: true } : undefined
  let onConfirm: () => unknown = onOk
  if (typed) {
    content = createElement(Fragment, null, content, createElement(TypedNameConfirm, { typed }))
    okButtonProps = { ...okButtonProps, disabled: !typedNameMatches(typed) }
    // A rejected promise keeps the dialog open; a plain return would close it without an answer.
    onConfirm = () => (typedNameMatches(typed) ? onOk() : Promise.reject(new Error('typed name does not match')))
  }

  // `okDisabledReason`: OK stays locked and says why (its tooltip; and, when the reason is drawn in the window, the button points at that line for a screen reader).
  const lockedBecause = okReasonOf(confirmation)
  if (lockedBecause) {
    okButtonProps = { ...okButtonProps, disabled: true, title: lockedBecause, ...(okReasonLine(confirmation) ? { 'aria-describedby': OK_REASON_ID } : {}) }
    onConfirm = () => Promise.reject(new Error('the confirmation is locked'))
  }

  return {
    cancelButtonProps: dismissButtonProps,
    cancelText: t('app.common.action.cancel'),
    content,
    okButtonProps,
    okText,
    onCancel,
    onOk: onConfirm,
    title,
    width: radius ? 560 : undefined,
    // Above the preview Drawer (1000) so the gate is never trapped behind it.
    zIndex: BLAST_RADIUS_CONFIRM_Z_INDEX,
  }
}

/** The minimum an antd modal instance must expose for the timeout to clean up after itself. */
export interface DismissableModal { destroy: () => void }

/**
 * Open a confirm dialog that DENIES if nobody answers.
 *
 * The confirm promise otherwise settles only on a click, so an unanswered dialog hung forever.
 * That is worse than it sounds: the caller holds a re-entrancy flag while a confirm is open and
 * resolves any LATER confirm false, so walking away from the screen silently turned every
 * subsequent action into a no-op with no dialog on screen to explain why.
 *
 * On timeout it denies (never confirms), destroys the dialog so the screen matches the decision,
 * and lets the caller clear its flag through the same settle path as a click.
 *
 * Extracted from the hook so it can be tested: inside the closure it needed a full render
 * harness, and "deny on silence" is a safety property that should not rest on an untested
 * setTimeout.
 */
export const confirmWithTimeout = (
  open: (onOk: () => void, onCancel: () => void) => DismissableModal,
  timeoutMs: number,
  onSettled?: () => void,
  /** Called when the silence ended the dialog (not on Cancel, not on OK): the caller says so, so the person is not left with a form and no word. */
  onTimeout?: () => void,
): Promise<boolean> => new Promise<boolean>((resolve) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  // `settled` rather than relying on clearTimeout alone: `open` may invoke its callback
  // SYNCHRONOUSLY (a test double does; a future modal could), in which case settle runs before
  // `timer` is even assigned, nothing is cleared, and the timer later destroys a dialog that is
  // already gone. Guarding the state rather than the timer makes the order irrelevant.
  let settled = false
  const settle = (value: boolean) => {
    if (settled) {
      return
    }
    settled = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    onSettled?.()
    resolve(value)
  }
  const onOk = () => { settle(true) }
  const onCancel = () => { settle(false) }
  const instance = open(onOk, onCancel)
  if (!settled) {
    timer = setTimeout(() => {
      instance.destroy()
      settle(false)
      onTimeout?.()
    }, timeoutMs)
  }
})

/**
 * Open the confirm dialog. With a typed-name gate, typing rebuilds the dialog's props (OK is a prop, and follows
 * whether the name matches); `build` is called again for that.
 */
export const openConfirmModal = (
  host: { confirm: (props: ModalFuncProps) => DismissableModal & { update: (props: ModalFuncProps) => void } },
  build: () => ModalFuncProps,
  typed?: TypedName,
): DismissableModal => {
  const instance = host.confirm(build())
  if (typed) {
    typed.refresh = () => { instance.update(build()) }
  }

  return instance
}
