import { Alert, Form as AntdForm, Result, Typography } from 'antd'
import useApp from 'antd/es/app/useApp'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useAgentDraft } from '../../components/Agentiko/agentDraft'
import { BrandFrameContext } from '../../components/BrandFrame'
import WidgetRenderer from '../../components/WidgetRenderer'
import { WidgetError } from '../../components/WidgetStates'
import { useHandleAction } from '../../hooks/useHandleActions'
import { resolveMessageKeys, t, useLocale, useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { secretFieldPaths, type SecretPath } from '../../utils/secretFields'
import { getEndpointUrl } from '../../utils/utils'
import { useDrawerContext } from '../Drawer/DrawerContext'

import { AttentionStatus } from './AttentionStatus'
import { ChangeReview } from './ChangeReview'
import { withoutListedChanges, withResolvedChanges } from './confirmationChanges'
import { withResolvedFields } from './confirmationFields'
import { withControlDefaults } from './controlDefaults'
import { DraftStatus, RestoredDraft } from './DraftStatus'
import { DrawerFooter } from './DrawerFooter'
import { EditRequestContext, type EditRequest } from './editRequest'
import { FailedFieldsContext, FieldErrorsContext } from './failedFields'
import { FieldCheckContext } from './fieldCheck'
import { applyFieldConfig, hasFillTextarea } from './fieldConfig'
import { collectDependencies, dependentsToClear, type FieldPath } from './fieldDependencies'
import { FormIdContext } from './fieldDomId'
import { anyInputType } from './fieldInputs'
import { createOptionRegistry } from './fieldOptions'
import { antdRequiredMark, type FieldPresentation, FieldPresentationContext } from './fieldPresentation'
import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'
import { convertDayjsToISOString, nameOf } from './formDrafts'
import { extraEndpointsOf, FormExtra } from './FormExtra'
import { FormFrameHeader } from './FormFrameHeader'
import { FormHeading } from './FormHeading'
import { FooterNotice, FormNotices } from './FormNotices'
import { FormResult } from './FormResult'
import { ChangeRowsContext, FrameSummaryContext, type FrameSummary, HeaderToolsContext, RequiredLeftContext } from './frameContexts'
import { submittedValues } from './hiddenFields'
import { labelledOptionsProblem, recordSchemaLabels } from './labelledOptions'
import { isFramedSchema } from './outlineModel'
import { previewSentence } from './previewSentence'
import { RefusalAlert } from './RefusalAlert'
import { nothingToReset } from './resetGuard'
import { emptySecrets, useStartAgain } from './restartAfterCreate'
import { ReviewButtons } from './ReviewButtons'
import { buildReview, reviewTitle, reviewVerbOf } from './reviewModel'
import { ReviewStep } from './ReviewStep'
import { reviewSubjectOf } from './reviewSubject'
import { ReviewSummary } from './ReviewSummary'
import { missingHidden, withRootHidden } from './rootHidden'
import { SchemaForm } from './SchemaForm'
import { revealFailedField } from './scrollFailedField'
import { secondaryActionButtons, useClearExtrasOnEdit } from './SecondaryActions'
import { SecretFieldsContext, type SecretFieldsRegistry } from './secretFieldsRegistry'
import { seedsAnUpdate } from './seedValues'
import { useSourcePicks, useUntickOnTextChange } from './sourcePicks'
import { SourceUnavailable } from './SourceUnavailable'
import { SubmitFailureAlert } from './SubmitFailureAlert'
import { submitModeProblem } from './submitPost'
import { TypedConfirmationInput } from './TypedConfirmationInput'
import { UnsavedBar } from './UnsavedBar'
import { useBarSticks } from './useBarSticks'
import { useChangedWrite } from './useChangedWrite'
import { useCheckOpenValues } from './useCheckOpenValues'
import { useDrawerEdit } from './useDrawerEdit'
import { useEffectiveInitialValues } from './useEffectiveInitialValues'
import { useFieldAttention } from './useFieldAttention'
import { FormRefsContext } from './useFieldOptions'
import { useFormDrafts } from './useFormDrafts'
import { useFormLeaveGuard } from './useFormLeaveGuard'
import { useOpenedWrite } from './useOpenedWrite'
import { useRefusal } from './useRefusal'
import { useFieldLabelRegistry } from './useRegisterFieldLabel'
import { useReportFormPhases } from './useReportFormPhases'
import { CooldownStatus, useSubmitCooldown } from './useSubmitCooldown'
import { useSubmitFailure } from './useSubmitFailure'
import { useSubmitGate } from './useSubmitGate'
import { useSubmitPost } from './useSubmitPost'
import { useUnsavedChanges } from './useUnsavedChanges'
import { fieldlessSchemaMessage } from './utils'
import { resultWithoutLink } from './withoutLinkResult'

const NO_CHANGES: readonly never[] = []

export type FormWidgetData = WidgetType['spec']['widgetData']

export { convertDayjsToISOString }

/**
 * Which fields in the review still hold the value Agentiko wrote?
 *
 * Not simply "which keys did the agent touch". A field the human CORRECTED after the agent filled
 * it is the human's own, and marking it would over-claim in the other direction — so the mark is
 * granted only while the submitted value still equals what the agent wrote. Compared by JSON
 * shape because form values are plain scalars, arrays and objects.
 */
export const agentAuthoredKeys = (
  authored: Record<string, unknown>,
  values: Record<string, unknown>,
): string[] => Object.keys(authored).filter((key) => {
  if (!(key in values)) {
    return false
  }
  try {
    return JSON.stringify(values[key]) === JSON.stringify(authored[key])
  } catch {
    // a circular/unserialisable value: do not claim it
    return false
  }
})

export { ReviewSummary }

/**
 * Composable Form: provides the antd Form context + submit, and renders its
 * child form-control widgets (Input/Select/Switch/…) which self-bind by
 * `Form.Item` name. There is no client-side schema generator — a CR that needs
 * to build fields from a source schema does so server-side via a jq expression
 * in `widgetDataTemplate` that populates `items`.
 *
 * When `reviewBeforeSubmit` is set (inline render only), the primary button first
 * validates and reveals an in-place read-only Review of the entered values; the form
 * stays mounted (hidden) so "Back to edit" keeps every value, and the final Review-step
 * button runs the same submit action. Default (flag off) is unchanged.
 */
const Form = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widget, widgetData }: WidgetProps<FormWidgetData>) => {
  useTranslation()
  const locale = useLocale()
  const { actions, autocomplete, buttonConfig, checkboxes, clearExtrasOnEdit, dependencies: optionDependencies, disabled, displayingDependencies, draftActionId, fieldChecks, fieldHelp, fieldInputs, fieldLayout, footerNotice, hasFeedback, initialValues, items, layout, notice, noticeVariant, notices, objectFields, optionLabels, preview, propertiesToHide, publicSource, requiredMark, reviewBeforeSubmit, schema, secondaryActions, size, sourcePicks, stringSchema, submitActionId, submitActionSelector, submitCooldown, submitDisabled: submitDisabledByData, submitDisabledWhenPristine, submitNeedsSource, submitPost, suggestions, textareas, title, typedConfirmation, unsavedChangesBar, validationMessages } = widgetData
  const barSticks = useBarSticks()
  // `sourcePicks`: the entry of the public source's list for the viewer's language, per pick (sourcePicks.ts). No picks, no read.
  const { data: sourceData, pending: sourcePending, picks: sourcePicksState, reload: reloadSource, retry: retrySource, unavailable: sourceUnavailable, verdict: sourceVerdict } = useSourcePicks(publicSource?.path, sourcePicks, submitPost?.bodyViewerLanguage !== undefined)
  // `sourceUnavailable`: the texts of the ticks are not known (the read ended with no data, whatever the reason). No tick is drawn, so the form is not sent without them.
  // Prefer `stringSchema` (the schema as a raw JSON STRING) when present: `JSON.parse`
  // preserves the object's key insertion order, so a server that hands us the blueprint's
  // values.schema.json verbatim (e.g. from the per-blueprint jsonschema ConfigMap, which
  // keeps authoring order) renders fields in that order — unlike the `schema` object sourced
  // from the CRD's openAPIV3Schema, whose properties map is serialized alphabetically. Falls
  // back to the `schema` object when stringSchema is absent or not valid JSON. Memoized so
  // the (potentially large) parse doesn't run on every controlled-form keystroke.
  // The field lists of widgetData (`autocomplete`, `checkboxes`, `dependencies`,
  // `displayingDependencies`, `objectFields`, `suggestions`) are then written on the fields they
  // name (fieldConfig.ts).
  const jsonSchema = useMemo<JSONSchema4 | undefined>(() => {
    let parsed: JSONSchema4 | undefined = schema
    if (typeof stringSchema === 'string' && stringSchema.trim() !== '') {
      try {
        // The sibling-key rule (`titleKey` beside `title`, `descriptionKey` beside `description`, at any depth).
        // WidgetRenderer resolves the widgetData OBJECT, and a string is opaque to it, so a schema carried as
        // `stringSchema` is resolved here, once, after the parse. The keys are removed as they resolve, so
        // nothing downstream (field code, rules, a validator) ever sees an unknown `<x>Key` keyword.
        parsed = resolveMessageKeys(JSON.parse(stringSchema) as JSONSchema4, 'Form stringSchema')
      } catch {
        // malformed string schema — fall back to the object schema
      }
    }

    return applyFieldConfig(parsed, { autocomplete, checkboxes, dependencies: optionDependencies, displayingDependencies, fieldChecks, fieldHelp, fieldInputs, fieldLayout, objectFields, optionLabels, picks: sourcePicksState, suggestions, textareas, validationMessages })
  // `locale` is read by no line above: resolveMessageKeys reads the active language itself, outside React, so
  // the memo's only way to know it changed is to depend on it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, schema, stringSchema, autocomplete, checkboxes, optionDependencies, displayingDependencies, fieldChecks, fieldHelp, fieldInputs, fieldLayout, objectFields, optionLabels, sourcePicksState, suggestions, textareas, validationMessages])
  const presentation = useMemo<FieldPresentation>(() => ({
    hasFeedback: hasFeedback === 'rules' || hasFeedback === 'none' ? hasFeedback : undefined,
    requiredMark: requiredMark === 'optional' || requiredMark === 'hidden' ? requiredMark : undefined,
  }), [hasFeedback, requiredMark])
  const { close: closeDrawerWindow, footerSlot, insideDrawer, setDrawerData } = useDrawerContext()
  // Inside a Card's `brand` frame the title is the brand heading, with the installation line under it.
  const inBrandFrame = useContext(BrandFrameContext)

  const { notification } = useApp()
  const { handleAction, isActionLoading } = useHandleAction()
  const [form] = AntdForm.useForm()
  /* https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button#form */
  const formId = useId()

  // A controlled instance so the draft handler can read the live store (incl. values
  // seeded via initialValues but not rendered, e.g. the per-user draft key) — onFinish
  // only yields validated, registered fields.

  // In-place Review state: the validated values captured on "Review →" (null = editing).
  const [reviewValues, setReviewValues] = useState<Record<string, unknown> | null>(null)
  const reviewing = !!reviewBeforeSubmit && reviewValues !== null
  // "Edit" on a review group: the section to show on the form, and focus on its first field (editRequest.ts).
  const [editRequest, setEditRequest] = useState<EditRequest | null>(null)
  const fieldsRoot = useRef<HTMLDivElement>(null)
  const editRequestValue = useMemo(() => ({ request: editRequest, root: fieldsRoot }), [editRequest])
  const [failedFields, setFailedFields] = useState<FieldPath[] | null>(null)
  // The frame's header tools ("Show keys") and the required fields still empty (its action bar summary).
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null)
  const [requiredLeft, setRequiredLeft] = useState<string[]>([])
  const [frameSummary, setFrameSummary] = useState<FrameSummary>({ allRequiredFilled: false, changed: 0 })
  // Every field holding an error, from the browser's rules or the cluster's refusal: counted on the
  // section navigator and in the action bar, and walked by "Go to next" (useFieldAttention.ts).
  const { fieldLabels, fieldLabelsVersion } = useFieldLabelRegistry()
  const attention = useFieldAttention({ fieldLabels, fieldLabelsVersion, form, formId, schema: jsonSchema, showFailed: setFailedFields })

  const cooldown = useSubmitCooldown(submitCooldown)

  // `submitPost` / `fieldChecks`: the token-less allow-listed post, and what an answer put on
  // screen — a Result instead of the form, an inline Alert above the buttons (useSubmitPost.ts).
  const { alert: submitAlert, checkEnv, lacksExtras, posting, reopen, result: formResult, submit: postSubmit } = useSubmitPost(form, attention.applyErrors, submitPost, cooldown.onAnswer, { data: sourceData, picks: sourcePicksState, reload: reloadSource })
  // A tick belongs to the text it was given for: when the text a checkbox draws changes, the box is unticked (sourcePicks.ts).
  useUntickOnTextChange(form, checkboxes ?? [], sourcePicksState)
  // A checkbox's `withoutLinkResult`: with no link to draw (decided once the source was read) this Result stands in place of the form.
  const shownResult = formResult ?? resultWithoutLink(checkboxes, sourcePicksState, !sourcePending) ?? null
  // A save the apiserver refused with field causes: shown on its fields (useRefusal.ts).
  const refused = useRefusal({ applyErrors: attention.applyErrors, busy: isActionLoading || reviewing, form, hide: propertiesToHide, onMarked: attention.failed, schema: jsonSchema, showFailed: setFailedFields })
  // The summary lists what is still marked: a field the person has fixed leaves it.
  const stillRefused = {
    also: refused.refusal?.also ?? [],
    fields: (refused.refusal?.fields ?? []).filter(({ path }) => refused.standing.some((each) => each.join('.') === path.join('.'))),
    message: refused.refusal?.message,
  }

  // Agentiko AgentDraft (Phase 3 gated form-fill): values Agentiko proposes for the create form;
  // the user still reviews and presses Create. Applied imperatively below via setFieldsValue (NOT
  // via initialValues — see that effect for why). Empty/absent when Agentiko isn't driving.
  // `nonce` is bumped by the provider on each NEW draft — the apply effect keys off it so a
  // widget refetch (which recomputes `safeAgentDraft`'s identity) can't re-apply a stale draft.
  const { draft: pendingDraft, nonce: draftNonce } = useAgentDraft()
  // What a save sends, and what counts as edited, belong to the answer the form was opened with (useOpenedWrite.ts, #1438).
  const { accepted, discarding, draftFilled, edited, opened, spent, typed: personTyped } = useOpenedWrite({ actions, initialValues, resourcesRefs, widget }, form, draftNonce)
  const agentDraft = spent === draftNonce ? undefined : pendingDraft

  // Client-side draft persistence (NO backend): a half-finished form is saved to localStorage
  // under the per-form key the RA seeds as `__owner` (username__namespace__name) and resumed on
  // mount — replacing the former blueprint-drafts ConfigMap, so no frontend-entered field touches
  // the backend; the draft lives only in this browser.
  const draftOwner = typeof initialValues?.__owner === 'string' ? initialValues.__owner : undefined
  // The form's SECRET fields (`format: password` / `writeOnly: true`). Only ever typed by the
  // human: never prefilled (schema default, initialValues, a refetch, a saved draft, an Agentiko
  // draft), never saved to a local draft, and never sent to /jq (handed to the action below).
  // A composable Form (`items`) learns its secret fields from its child widgets — a password
  // Input registers itself (secretFieldsRegistry.ts).
  const [widgetSecretPaths, setWidgetSecretPaths] = useState<SecretPath[]>([])
  const secretRegistry = useMemo<SecretFieldsRegistry>(() => ({
    register: (path) => {
      setWidgetSecretPaths((current) => [...current, path])
      return () => { setWidgetSecretPaths((current) => current.filter((each) => each !== path)) }
    },
  }), [])
  const secretPaths = useMemo(() => [...secretFieldPaths(jsonSchema), ...widgetSecretPaths], [jsonSchema, widgetSecretPaths])

  // The draft this form opened with, what it holds that nothing has kept, and the way to keep it (useFormDrafts.ts).
  const drafts = useFormDrafts({ draftOffered: !!draftActionId, form, owner: draftOwner, schema: jsonSchema, secretPaths, sent: !!formResult })
  const savedDraft = drafts.seed

  // The RESTActions a field's `resourceRefId` can name (see useFieldOptions.ts), and
  // what those fields showed — the labels the Review prints, the closed lists values must be in.
  const [optionRegistry] = useState(createOptionRegistry)
  // The schema's own labelled choices are remembered too: a later schema may no longer offer one a person has picked.
  useEffect(() => { recordSchemaLabels(jsonSchema, optionRegistry) }, [jsonSchema, optionRegistry])
  const formRefs = useMemo(() => ({ deniedRefIds, fieldLabels, options: optionRegistry, resourcesRefs }), [deniedRefIds, fieldLabels, optionRegistry, resourcesRefs])

  // A field whose options depend on another (`dependencies`) is cleared when the
  // PERSON changes that other field — its value was picked from options the new one no longer
  // yields — and so is whatever depends on it in turn. antd fires onValuesChange for user input
  // only: initial values, a refetch, a resumed draft and an Agentiko draft set fields
  // programmatically and keep every value they set, dependent ones included.
  const dependencies = useMemo(() => collectDependencies(jsonSchema).dependencies, [jsonSchema])
  const clearOnEdit = useClearExtrasOnEdit(clearExtrasOnEdit)
  const onValuesChange = (changed: unknown) => {
    personTyped()
    refused.edited(changed)
    // An answer about what was typed does not outlive it (`clearExtrasOnEdit`).
    clearOnEdit()
    if (!dependencies.length) { return }
    for (const path of dependentsToClear(dependencies, changed, (at) => form.getFieldValue(at) as unknown)) {
      form.setFieldValue(path, undefined)
    }
  }

  // A save of a form that edits an object sends only what the person changed (hooks/changedWrite.ts).
  const changedWrite = useChangedWrite({ edited, hide: propertiesToHide, initialValues, labels: fieldLabels, schema: jsonSchema, secretPaths, store: () => form.getFieldsValue(true) as Record<string, unknown> })
  const opensWithValues = Object.keys(initialValues ?? {}).some((key) => !key.startsWith('__'))
  const { agentAuthoredRef, effectiveInitialValues } = useEffectiveInitialValues({ agentDraft, deepDefaults: !seedsAnUpdate({ actions, resourcesRefs, submitActionId, submitActionSelector, submitPost }), draftFilled, draftNonce, form, initialValues, jsonSchema, propertiesToHide, savedDraft, secretPaths })

  // Refetch-vs-dirty-form reconciliation (issue #33). A live-refresh/event-driven refetch
  // replaces `widgetData` (schema + initialValues get NEW identities) WITHOUT remounting the
  // Form (WidgetRenderer keeps the element tree stable), and antd applies `initialValues` on
  // mount only — so by default a refetch changes nothing the user can see. This effect adds the
  // one desirable exception: while the form is fully PRISTINE (no field touched by the user),
  // re-seed the freshly-fetched initialValues so an idle form tracks server state. It re-seeds
  // via `setFields` with `touched: false` — NOT `setFieldsValue`, which marks changed fields
  // touched and would make the first server-side change freeze all future ones. The moment the
  // user has touched ANY field, refetched initialValues are never applied again: user input
  // wins, while fresh schema/options still flow in through the normal re-render.
  const startFormAgain = useStartAgain(form, { initialValues, jsonSchema, secretPaths, seeded: effectiveInitialValues }, drafts.succeeded)
  const lastSeededInitialsRef = useRef(effectiveInitialValues)
  // Before the browser paints, and the changes are counted again at once: a new answer is no change of the person's, not even for one frame.
  const [seeds, setSeeds] = useState(0)
  useLayoutEffect(() => {
    if (lastSeededInitialsRef.current === effectiveInitialValues) { return }
    lastSeededInitialsRef.current = effectiveInitialValues
    if (edited()) { return }
    form.setFields(Object.entries(effectiveInitialValues).map(([name, value]) => ({ name, touched: false, value }))); drafts.rebase()
    setSeeds((count) => count + 1)
  }, [drafts, effectiveInitialValues, form, edited])

  useCheckOpenValues(form, { edited, sync: attention.sync, values: effectiveInitialValues })

  // A form in a drawer: its footer, how many values it changed, and its Review (useDrawerEdit.ts).
  // `preserve`: it wakes on any change of the store, a list's hiddenFields included (they are not registered, but they ride
  // with their row). What it counts is what a submit sends: the registered values completed with those fields.
  // The notice that stands in place of the source's texts has its own Try again, so the greyed Submit does not offer a second one.
  const storeValues = AntdForm.useWatch([], { form, preserve: true }) as Record<string, unknown> | undefined
  const liveValues = useMemo(
    () => storeValues && convertDayjsToISOString(submittedValues(form.getFieldsValue() as Record<string, unknown>, form.getFieldsValue(true) as Record<string, unknown>, jsonSchema, secretPaths)),
    // seeds, storeValues: the form is read here, and these two say that it holds something else
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seeds, storeValues, form, jsonSchema, secretPaths],
  )
  // One count of changes for the footer, the bar and the primary button (`submitDisabledWhenPristine`), against one opening state.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- seeds, storeValues: as above
  const openedWith = useMemo(() => (jsonSchema?.properties ? effectiveInitialValues : withControlDefaults(form, effectiveInitialValues)), [seeds, storeValues, effectiveInitialValues, form, jsonSchema])
  const drawerEdit = useDrawerEdit({ fieldLabels, fieldLabelsVersion, hide: propertiesToHide, initial: openedWith, insideDrawer, optionLabels: optionRegistry, reviewValues, reviewing, schema: jsonSchema, secretPaths: widgetSecretPaths, setDrawerData, values: liveValues })
  const { awaitingEvent, liveChanges, reviewChanges, setAwaitingEvent } = drawerEdit
  // How the last submit ended when it was not accepted and not a refusal of fields: shown inline, and the wait is over.
  const submitFailure = useSubmitFailure(uid, () => { setAwaitingEvent(false) })
  const pageChanges = useUnsavedChanges({ enabled: (!!unsavedChangesBar || !!submitDisabledWhenPristine) && !insideDrawer, fieldLabels, fieldLabelsVersion, hide: propertiesToHide, initial: openedWith, optionLabels: optionRegistry, schema: jsonSchema, secretPaths: widgetSecretPaths, values: liveValues })

  // What keeps the primary button disabled (one value for both renders: the action bar and the drawer header).
  const { blockedByTyping, confirmation: activeConfirmation, reviewBlocked, setTyped, submitBlocked, submitDanger, submitDisabledReason, submitHeld, submitRetry, typed } = useSubmitGate(form, { actions, postCheck: { needsSource: submitNeedsSource, path: submitPost?.path, sourcePath: publicSource?.path }, primaryDanger: buttonConfig?.primary?.danger, pristine: !!submitDisabledWhenPristine && (liveChanges ?? pageChanges)?.changed === 0, submitActionId, submitDisabledByData: submitDisabledByData || sourceUnavailable || cooldown.remaining > 0, typedConfirmation })

  // Tell the page when the Review step shows or a Result replaces the form, so a wizard Steps can follow.
  // Opened without the extras it needs, the form was never there either: nothing was started.
  useReportFormPhases(formId, { notOffered: lacksExtras || (!formResult && !!shownResult), result: !!formResult, resultFailed: formResult?.status === 'warning' || formResult?.status === 'error', reviewing })

  // The actions of the answer the form was opened with (useOpenedWrite.ts).
  const allActions = Object.values(opened().actions ?? {}).flat()

  // Field-conditional submit routing: when `submitActionSelector` is set, the effective submit
  // action is chosen at submit time from the value of the named field (e.g. a "target cluster"
  // Select where "local" posts the blueprint instance and a remote spoke posts a RemoteInstall).
  // Falls back to the selector's `default`, then the static `submitActionId`, then `action`.
  // A copy action names no resource ref; every other action does.
  const refIdOf = (candidate?: { id: string }) => (candidate && 'resourceRefId' in candidate ? candidate.resourceRefId : undefined)
  // The page's hidden fields go with every submit (rootHidden.ts); the Review and the change counts never show them.
  const refuseMissing = () => { notification.error({ description: t('app.common.actions.service.unbuildable'), message: t('app.common.actions.jq-failed.title') }) }
  const rootHidden = () => ({ hide: propertiesToHide, schema: jsonSchema, secretPaths, server: opened().initialValues })
  const resolveSubmitAction = (formValues: Record<string, unknown>) => {
    if (submitActionSelector?.field) {
      const rawValue = withRootHidden(formValues, rootHidden())[submitActionSelector.field]
      // The selector field is an enum Select — its value is a string. Non-string values have no
      // mapping and fall through to `default` / `submitActionId`.
      const key = typeof rawValue === 'string' ? rawValue : ''
      const id = submitActionSelector.map?.[key] ?? submitActionSelector.default ?? submitActionId
      const picked = allActions.find((candidate) => candidate.id === id)
      if (picked) { return picked }
    }
    return allActions.find(({ id }) => id === submitActionId)
  }

  useFormLeaveGuard({
    changed: drafts.changedNow,
    count: drafts.changed,
    name: () => nameOf(drafts.snapshot()),
    saveDraft: drafts.save,
    scope: insideDrawer ? 'drawer' : 'page',
    verb: () => {
      const picked = resolveSubmitAction(drafts.snapshot())
      const verb = submitPost ? 'POST' : resourcesRefs?.items?.find(({ id }) => id === refIdOf(picked))?.verb
      return reviewVerbOf(verb) === 'update' ? 'update' : 'create'
    },
  })

  const onSubmit = async (formValues: Record<string, unknown>) => {
    if (blockedByTyping) { return }
    refused.clear()
    submitFailure.clear()
    // `submitPost`: POST to the allow-listed path; the form stays mounted, disabled, button loading.
    if (submitPost) {
      await postSubmit(submitPost, withRootHidden(convertDayjsToISOString(formValues), rootHidden()))
      return
    }
    // The write is the one the form was opened with (useOpenedWrite.ts), not the newest answer's.
    const effectiveAction = resolveSubmitAction(formValues)

    if (!effectiveAction) {
      notification.error({
        description: t('app.widgets.form.no-action', { id: submitActionId }),
        message: t('app.common.actions.error-title'),
      })

      return
    }

    if (effectiveAction.type !== 'rest' && effectiveAction.type !== 'service') {
      notification.error({
        // P17: `type !== 'rest'` is a chart-authoring mistake, and the person looking at the form
        // cannot fix it. Tell them the form cannot submit and who can; the detail stays in the
        // console for whoever maintains the chart.
        description: t('app.widgets.form.not-configured'),
        message: t('app.widgets.form.cannot-submit'),
      })

      return
    }

    if (effectiveAction.type === 'rest' && effectiveAction.onEventNavigateTo) {
      setAwaitingEvent(true)
    }

    const values = withRootHidden(convertDayjsToISOString(formValues), rootHidden())
    const missing = missingHidden(effectiveAction, values, rootHidden())
    if (missing.length > 0) {
      refuseMissing()
      return
    }

    // X5: this submit is a `krateo.form.submit` interaction. The SPAN IS NOT STARTED HERE: the
    // dispatcher starts it past the blast-radius confirm, which the contract's boundary excludes.
    // Reaching antd's onFinish means validation passed; a validation failure is unmeasured.
    // The write's confirmation lists what this submit changes, old to new (`confirmation.changes`), from what
    // the form opened with: only the Form knows both.
    // A drawer's Review has just listed old and new for every value, so the confirmation does not list them again.
    // A form that creates and stays open starts again once its write was accepted (restartAfterCreate.ts).
    const afterAccepted = accepted(() => {
      changedWrite.accepted(values)
      emptySecrets(form, secretPaths)
      startFormAgain(effectiveAction, opened().resourcesRefs)
    })
    // `confirmation.fields` says the form's answers in the same dialog's words (confirmationFields.ts); a secret answer is never read.
    const confirmed = withResolvedFields(insideDrawer && reviewBeforeSubmit ? withoutListedChanges(effectiveAction) : withResolvedChanges(effectiveAction, effectiveInitialValues, values), values, { optionLabels: optionRegistry, schema: jsonSchema, secretPaths })
    await handleAction(confirmed, opened().resourcesRefs, values, opened().widget, undefined, deniedRefIds, secretPaths, 'form.submit', refused.onRefused, undefined, cooldown.wrapFailed(submitFailure.show), undefined, cooldown.wrapSucceeded(afterAccepted), opensWithValues ? changedWrite.runtime(values) : undefined)
    setTyped('')
  }

  // On a validated submit: with review-before-submit on and still editing, capture the
  // values and switch to the in-place Review step instead of submitting. Otherwise submit.
  const onFinish = (registered: Record<string, unknown>) => {
    // Only the button knew the data, the pristine form or the typed confirmation held the submit: Enter in a field or `form.submit()` reached this without it.
    // On the edit step of a reviewBeforeSubmit form it only opens the Review, which writes nothing: its own gate holds it (`reviewBlocked`).
    if (reviewBeforeSubmit && reviewValues === null ? reviewBlocked : submitHeld) { return }
    // The registered fields lack a list's hiddenFields (they ride with a row without being drawn): put them back from the store.
    const formValues = submittedValues(registered, form.getFieldsValue(true) as Record<string, unknown>, jsonSchema, secretPaths)
    if (reviewBeforeSubmit && reviewValues === null) {
      setReviewValues(convertDayjsToISOString(formValues))

      return
    }

    void onSubmit(formValues)
  }

  // What the write the Review will send is, from the action it will run (or the allow-listed post).
  const reviewAction = reviewValues ? resolveSubmitAction(reviewValues) : undefined
  const reviewVerb = reviewVerbOf(submitPost ? 'POST' : resourcesRefs?.items?.find(({ id }) => id === refIdOf(reviewAction))?.verb)
  const review = useMemo(
    () => (reviewValues ? buildReview({ agentKeys: agentAuthoredKeys(agentAuthoredRef.current, reviewValues), fieldLabels, hide: propertiesToHide, optionLabels: optionRegistry, schema: jsonSchema, secretPaths: widgetSecretPaths, values: reviewValues }) : null),
    // fieldLabelsVersion: the registry is mutable; the counter says a label arrived (useFieldLabelRegistry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reviewValues, fieldLabels, fieldLabelsVersion, propertiesToHide, optionRegistry, jsonSchema, widgetSecretPaths],
  )
  // A save the cluster refused with field causes while the Review was showing: the errors are on the
  // form's fields (and its outline and action bar), so the person is taken back to them.
  const refusedWhileReviewing = reviewing && !!refused.refusal
  useEffect(() => {
    if (refusedWhileReviewing) { setReviewValues(null) }
  }, [refusedWhileReviewing])

  // "Review · <blueprint or kind>": the schema's own title (a blueprint's), else the kind the action writes.
  const reviewRef = resourcesRefs?.items?.find(({ id }) => id === refIdOf(reviewAction))
  const payloadKind = (reviewRef?.payload as { kind?: unknown } | undefined)?.kind
  const reviewSubject = reviewSubjectOf(jsonSchema?.title, payloadKind)

  if (!jsonSchema?.properties && !items?.length) {
    // A schema with no fields that SAYS why is content, not a broken widget (fieldlessSchemaMessage).
    const message = fieldlessSchemaMessage(jsonSchema)
    if (message) {
      return (
        <div className={styles.message}>
          <Result status='info' subTitle={message.description} title={message.title} />
        </div>
      )
    }
    return (
      <WidgetError technical={t('app.widgets.form.nothing')} />
    )
  }

  // Exactly one way to submit: `submitPost`, or `actions` with `submitActionId`. Neither leaves the
  // primary button with nothing to do, and both leave it ambiguous, so the CR is refused here,
  // saying which (submitModeProblem). Every CR from before `submitPost` has the second.
  // So is a labelled-options field whose `enum` and `oneOf` disagree (labelledOptions.ts).
  const configProblem = submitModeProblem(widgetData) ?? labelledOptionsProblem(jsonSchema)
  if (configProblem) {
    return (
      <WidgetError technical={configProblem} />
    )
  }

  // A `submitPost` response or a `fieldChecks` answer with a `result`: it replaces the form.
  if (shownResult) {
    return (
      <div className={styles.form} data-inside-drawer={insideDrawer}>
        <FormResult onReopen={(clear) => { (clear ? discarding(reopen) : reopen)(clear) }} refs={{ deniedRefIds, failedRefs, resourcesRefs }} result={shownResult} />
      </div>
    )
  }

  const busy = isActionLoading || posting
  const secondaryButtons = secondaryActionButtons({ actions: allActions, attention, busy: isActionLoading, declared: secondaryActions, deniedRefIds, disabled: posting || disabled, form, formId, handleAction, hidden: rootHidden, jsonSchema, refuse: refuseMissing, refused, resourcesRefs: opened().resourcesRefs, secretPaths, setFailedFields, submitFailure, widget: opened().widget })
  // A form in a drawer keeps its footer while the write is on its way: the primary goes busy, as the Review's does.
  const drawerFooter = insideDrawer && footerSlot && liveChanges
    ? createPortal(
      <DrawerFooter
        attention={<AttentionStatus allFilled={false} fields={attention.fields} left={requiredLeft} onNext={attention.goToNext} refused={attention.allRefused(refused.standing)} />}
        busy={busy}
        buttonConfig={buttonConfig}
        changed={reviewChanges?.changed ?? liveChanges.changed}
        danger={submitDanger}
        disabled={awaitingEvent || posting}
        form={formId}
        onBack={() => { setReviewValues(null) }}
        onCancel={() => { closeDrawerWindow?.() }}
        onSave={() => { if (reviewValues) { void onSubmit(reviewValues) } }}
        reviewable={!!reviewBeforeSubmit}
        reviewing={reviewing}
        saveDisabled={submitBlocked || awaitingEvent}
        secondaryActions={secondaryButtons}
        submitDisabled={(reviewBeforeSubmit ? reviewBlocked : submitBlocked) || awaitingEvent} submitDisabledReason={submitDisabledReason} submitRetry={sourceUnavailable ? undefined : submitRetry}
      />,
      footerSlot,
    )
    : null

  // If the form is inside a Drawer, buttons are already rendered in the Drawer
  const shouldRenderButtonsInsideForm = !insideDrawer

  let primaryLabel = buttonConfig?.primary?.label || t(reviewVerb === 'update' ? 'app.widgets.form.save' : 'app.widgets.form.create')
  if (busy) { primaryLabel = t(reviewVerb === 'update' ? 'app.widgets.form.saving' : 'app.widgets.form.creating') }

  const sendReview = () => {
    if (reviewValues && !submitBlocked) { void onSubmit(reviewValues) }
  }
  const reviewButtons = (
    <ReviewButtons busy={busy} buttonConfig={buttonConfig} counts={review} danger={submitDanger} onBack={() => { setReviewValues(null) }} onSubmit={sendReview} primaryLabel={primaryLabel} submitDisabled={submitBlocked} />
  )

  // `buttonConfig.extraRefIds`: a ref the caller may not read, or that names no ref, is left out, as Card leaves out its slots.
  const extraEndpoints = extraEndpointsOf(buttonConfig?.extraRefIds, resourcesRefs, deniedRefIds)

  const editButtons = (
    <FormExtra
      attention={<><AttentionStatus allFilled={frameSummary.allRequiredFilled} changed={frameSummary.changed} fields={attention.fields} left={requiredLeft} onNext={attention.goToNext} refused={attention.allRefused(refused.standing)} />{drafts.save && drafts.savedAt ? <DraftStatus at={drafts.savedAt} unsaved={drafts.changed > 0} /> : null}<CooldownStatus remaining={cooldown.remaining} /></>}
      buttonConfig={buttonConfig}
      danger={submitDanger}
      disabled={busy || undefined}
      extraEndpoints={extraEndpoints}
      form={formId}
      loading={busy}
      nothingToReset={nothingToReset({ hasItems: (items?.length ?? 0) > 0, hide: propertiesToHide ?? [], properties: jsonSchema?.properties })}
      onDraft={drafts.save}
      secondaryActions={secondaryButtons}
      submitDisabled={reviewBeforeSubmit ? reviewBlocked : submitBlocked} submitDisabledReason={submitDisabledReason}
      submitLabel={reviewBeforeSubmit ? (buttonConfig?.review?.label || t('app.widgets.form.review-button')) : undefined}
      submitRetry={sourceUnavailable ? undefined : submitRetry}
    />
  )

  // A form with a frame (two sections or more, SchemaForm) has a header of its own: the eyebrow and
  // subtitle only where the form or its schema says them, and the slot "Show keys" sits in.
  let frameHeader: React.ReactNode = null
  const heading = typeof title === 'string' ? title.trim() : ''
  const eyebrow = reviewSubject && reviewSubject !== heading ? t(reviewVerb === 'update' ? 'app.widgets.form.eyebrow-edit' : 'app.widgets.form.eyebrow-new', { label: reviewSubject }) : undefined
  const subtitle = typeof jsonSchema?.description === 'string' && jsonSchema.description.trim() ? jsonSchema.description : undefined
  const framed = !!jsonSchema?.properties && isFramedSchema(jsonSchema.properties, propertiesToHide ?? [], [])
  if (framed && !inBrandFrame && !reviewing && (heading || eyebrow || subtitle)) {
    frameHeader = <FormFrameHeader eyebrow={eyebrow} heading={heading} setSlot={setToolsSlot} subtitle={subtitle} />
  }

  // `preview`: the sentence the form's values say as they are typed (previewSentence.ts).
  const previewText = preview && !reviewing ? previewSentence({ catalogKey: preview.catalogKey, locale, sentence: preview.sentence, values: liveValues, whenComplete: preview.whenComplete }) : undefined

  const formClass = [styles.form, inBrandFrame && styles.signInForm, layout === 'inline' && styles.formInline, framed && !inBrandFrame && styles.formFramed, insideDrawer && hasFillTextarea(jsonSchema) && styles.formFills].filter(Boolean).join(' ')

  let footer: React.ReactNode = null
  if (shouldRenderButtonsInsideForm) {
    footer = reviewing ? reviewButtons : editButtons
    if (unsavedChangesBar && pageChanges && !reviewing) {
      footer = <UnsavedBar buttonConfig={buttonConfig} changes={pageChanges} danger={submitDanger} disabled={posting} form={formId} loading={isActionLoading || posting} onDiscard={discarding(() => { form.resetFields() })} submitDisabled={submitBlocked} submitDisabledReason={submitDisabledReason} submitRetry={sourceUnavailable ? undefined : submitRetry} />
    }
  }

  // Inside a Card's `brand` frame the form is the sign-in card's form (styles.signInForm): plain antd fields, no connector rail, the
  // action bar in the flow.
  return (
    // Inside a Card's `brand` frame the form is the sign-in card's form (styles.signInForm): plain
    // antd fields, no connector rail, the action bar in the flow.
    <div className={formClass} data-inside-drawer={insideDrawer}>
      {/* The form's own heading: it goes with the form when a Result replaces it. */}
      {frameHeader}
      {!frameHeader && typeof title === 'string' && title.trim() && !reviewing ? <FormHeading brand={inBrandFrame} title={title} /> : null}
      {/* A draft that came back with the form, said with its time (formDrafts.ts), and the way to drop it. */}
      {drafts.restored && !reviewing ? <RestoredDraft draft={drafts.restored} onDiscard={discarding(drafts.discard)} /> : null}
      {/* What a refused save came to (frames of the Form Field Errors mockup): above the fields. */}
      {refused.refusal && !reviewing && (stillRefused.fields.length > 0 || stillRefused.also.length > 0 || !!stillRefused.message)
        ? <RefusalAlert formId={formId} onJump={refused.jump} refusal={stillRefused} />
        : null}
      {/* Kept mounted (hidden in review) so "Back to edit" preserves every entered value. */}
      <div ref={fieldsRoot} style={reviewing ? { display: 'none' } : undefined}>
        <FormIdContext.Provider value={formId}>
          <AntdForm
            // While the submit is in flight the form stays on screen, its fields holding what is being sent.
            disabled={busy || disabled}
            form={form}
            id={formId}
            initialValues={effectiveInitialValues}
            layout={layout}
            // The fields' ids start with it (antd: `<name>_<path>`): two forms on one page never share one (fieldDomId.ts).
            name={formId}
            onFieldsChange={() => { attention.sync(); drafts.edited() }}
            onFinish={(formValues) => { onFinish(formValues as Record<string, unknown>) }}
            onFinishFailed={({ errorFields }) => {
              refused.clear()
              setFailedFields(errorFields.map(({ name }) => name))
              attention.failed(errorFields.map(({ name }) => name))
              // The first invalid field comes into view, with its message (scrollFailedField.ts), and has focus.
              if (errorFields[0]) { revealFailedField(form, errorFields[0].name, formId) }
            }}
            onReset={discarding()}
            onValuesChange={onValuesChange}
            // A `fieldInputs` type (email, url) would let the browser refuse the submit with its own
            // bubble before the form's rules run: the rules, under the fields, are the one report.
            {...(anyInputType(fieldInputs) ? { noValidate: true } : {})}
            requiredMark={antdRequiredMark(presentation.requiredMark, !!jsonSchema?.properties)}
            size={size}
          >
            {jsonSchema?.properties
              ? (
                <FormRefsContext.Provider value={formRefs}>
                  {/* What the schema's source could not carry — e.g. the blueprint formdef's CRD
                      fallback, which loses the authoring order of the fields. */}
                  <FormNotices notice={notice} noticeVariant={noticeVariant} notices={notices} />
                  <EditRequestContext.Provider value={editRequestValue}>
                    <FailedFieldsContext.Provider value={failedFields}>
                      <FieldErrorsContext.Provider value={attention.paths}>
                        <FieldPresentationContext.Provider value={presentation}>
                          <FieldCheckContext.Provider value={checkEnv}>
                            <HeaderToolsContext.Provider value={toolsSlot}>
                              <RequiredLeftContext.Provider value={setRequiredLeft}>
                                <FrameSummaryContext.Provider value={setFrameSummary}>
                                  <ChangeRowsContext.Provider value={liveChanges?.rows ?? NO_CHANGES}>
                                    <SchemaForm hide={propertiesToHide} schema={jsonSchema} />
                                    {sourceUnavailable ? <SourceUnavailable busy={sourceVerdict === 'busy'} retry={retrySource} /> : null}
                                  </ChangeRowsContext.Provider>
                                </FrameSummaryContext.Provider>
                              </RequiredLeftContext.Provider>
                            </HeaderToolsContext.Provider>
                          </FieldCheckContext.Provider>
                        </FieldPresentationContext.Provider>
                      </FieldErrorsContext.Provider>
                    </FailedFieldsContext.Provider>
                  </EditRequestContext.Provider>
                </FormRefsContext.Provider>
              )
              : (
                <FormRefsContext.Provider value={formRefs}>
                  <SecretFieldsContext.Provider value={secretRegistry}>
                    {items?.map(({ resourceRefId }, index) => {
                      const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
                      return endpoint ? <WidgetRenderer key={`${formId}-${index}`} widgetEndpoint={endpoint} /> : null
                    })}
                  </SecretFieldsContext.Provider>
                </FormRefsContext.Provider>
              )}
          </AntdForm>
        </FormIdContext.Provider>
      </div>
      {submitDanger && activeConfirmation && !reviewing ? <TypedConfirmationInput action={buttonConfig?.primary?.label || t('app.widgets.form.submit')} confirmation={activeConfirmation} disabled={posting || disabled} onChange={setTyped} value={typed} /> : null}

      {reviewing && insideDrawer && reviewChanges ? <ChangeReview model={reviewChanges} /> : null}
      {/* A form whose data disables the send (submitDisabled) says why on the Review too, where the
          disabled button is: the notices above the fields are not shown while it reviews. */}
      {reviewing && !insideDrawer && reviewValues && review && submitDisabledByData === true
        ? <FormNotices notice={notice} noticeVariant={noticeVariant} notices={notices} />
        : null}
      {reviewing && !insideDrawer && reviewValues && review
        ? (
          <ReviewStep
            busy={busy}
            eyebrow={reviewSubject}
            hide={propertiesToHide}
            model={review}
            onEdit={(section) => { setReviewValues(null); setEditRequest({ nonce: (editRequest?.nonce ?? 0) + 1, section }) }}
            schema={jsonSchema}
            title={reviewTitle(reviewVerb, reviewValues)}
            values={reviewValues}
            version={typeof jsonSchema?.version === 'string' && jsonSchema.version.trim() ? jsonSchema.version : undefined}
          />
        )
        : null}

      {/* What the form's values say, as plain text (`preview`): a status, so a screen reader hears it change. */}
      {previewText ? <Typography.Paragraph className={styles.preview} data-form-preview role='status'>{previewText}</Typography.Paragraph> : null}

      {/* What a `submitPost` response said, inline above the buttons — never a toast. */}
      {submitAlert
        ? <Alert description={submitAlert.description} role='alert' showIcon title={submitAlert.title} type={submitAlert.type} />
        : null}

      {/* A submit the cluster or the network did not accept, directly above the action bar. */}
      {submitFailure.failure ? <SubmitFailureAlert failure={submitFailure.failure} /> : null}

      {/* In a drawer the buttons live in the drawer's footer (portaled), so there is no action bar to draw here. */}
      {footer ? <div className={[styles.extra, barSticks.sticks ? styles.extraSticks : ''].filter(Boolean).join(' ')}>{footer}</div> : null}
      {footer && barSticks.sentinel ? <div aria-hidden className={styles.extraSentinel} ref={barSticks.sentinel} /> : null}
      {footer ? <FooterNotice text={footerNotice} /> : null}
      {drawerFooter}
    </div>
  )
}

export default Form
