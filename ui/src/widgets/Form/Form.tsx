import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Alert, Button, Collapse, Form as AntdForm, Result, Space, Spin, Typography } from 'antd'
import useApp from 'antd/es/app/useApp'
import dayjs from 'dayjs'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useAgentDraft } from '../../components/Agentiko/agentDraft'
import { BrandFrameContext } from '../../components/BrandFrame'
import WidgetRenderer from '../../components/WidgetRenderer'
import { useHandleAction } from '../../hooks/useHandleActions'
import { resolveMessageKeys, t, useLocale, useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { omitSecretPaths, secretFieldPaths, type SecretPath } from '../../utils/secretFields'
import { getEndpointUrl } from '../../utils/utils'
import { useDrawerContext } from '../Drawer/DrawerContext'

import { AttentionStatus } from './AttentionStatus'
import { buildChanges } from './changeModel'
import { ChangeReview } from './ChangeReview'
import { withoutListedChanges, withResolvedChanges } from './confirmationChanges'
import { DrawerFooter } from './DrawerFooter'
import { EditRequestContext, type EditRequest } from './editRequest'
import { FailedFieldsContext, FieldErrorsContext } from './failedFields'
import { FieldCheckContext } from './fieldCheck'
import { applyFieldConfig } from './fieldConfig'
import { collectDependencies, dependentsToClear, type FieldPath } from './fieldDependencies'
import { anyInputType } from './fieldInputs'
import { createOptionRegistry } from './fieldOptions'
import { antdRequiredMark, type FieldPresentation, FieldPresentationContext } from './fieldPresentation'
import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'
import { FormExtra } from './FormExtra'
import { FormFrameHeader } from './FormFrameHeader'
import { FormHeading } from './FormHeading'
import { FormResult } from './FormResult'
import { ChangeRowsContext, FrameSummaryContext, type FrameSummary, HeaderToolsContext, RequiredLeftContext } from './frameContexts'
import { labelledOptionsProblem } from './labelledOptions'
import { RefusalAlert } from './RefusalAlert'
import { buildReview, reviewTitle, reviewVerbOf } from './reviewModel'
import { setFormReviewing } from './reviewPhase'
import { ReviewStep } from './ReviewStep'
import { ReviewSummary } from './ReviewSummary'
import { SchemaForm } from './SchemaForm'
import { revealFailedField } from './scrollFailedField'
import { SecretFieldsContext, type SecretFieldsRegistry } from './secretFieldsRegistry'
import { formSections } from './sections'
import { SubmitFailureAlert } from './SubmitFailureAlert'
import { submitModeProblem } from './submitPost'
import { useFieldAttention } from './useFieldAttention'
import { FormRefsContext } from './useFieldOptions'
import { useRefusal } from './useRefusal'
import { useSubmitFailure } from './useSubmitFailure'
import { useSubmitPost } from './useSubmitPost'
import { fieldlessSchemaMessage, getDefaultsFromSchema, narrowAgentDraft } from './utils'
import { hiddenPaths, omitPaths } from './visibleWhen'

const NO_CHANGES: readonly never[] = []

export type FormWidgetData = WidgetType['spec']['widgetData']

/**
 * Returns a shallow copy of a flat object where Dayjs values are converted to ISO
 * strings (form-control values like DatePicker are Dayjs; they must be serialized).
 */
export const convertDayjsToISOString = (values: Record<string, unknown>) => {
  const result: Record<string, unknown> = {}

  Object.entries(values).forEach(([key, value]) => {
    result[key] = dayjs.isDayjs(value) ? value.toISOString() : value
  })

  return result
}

// localStorage key prefix for client-side form drafts (replaces the former blueprint-drafts
// ConfigMap): a half-finished form is saved/resumed entirely in the browser, so NO
// frontend-entered field is ever persisted on the backend.
const DRAFT_STORAGE_PREFIX = 'K_draft__'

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
const Form = ({ deniedRefIds, resourcesRefs, widget, widgetData }: WidgetProps<FormWidgetData>) => {
  useTranslation()
  const locale = useLocale()
  const { actions, autocomplete, buttonConfig, checkboxes, dependencies: optionDependencies, disabled, displayingDependencies, draftActionId, fieldChecks, fieldHelp, fieldInputs, fieldLayout, hasFeedback, initialValues, items, layout, notice, noticeVariant, notices, objectFields, propertiesToHide, requiredMark, reviewBeforeSubmit, schema, size, stringSchema, submitActionId, submitActionSelector, submitDisabled: submitDisabledByData, submitDisabledWhenPristine, submitPost, suggestions, textareas, title, validationMessages } = widgetData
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

    return applyFieldConfig(parsed, { autocomplete, checkboxes, dependencies: optionDependencies, displayingDependencies, fieldChecks, fieldHelp, fieldInputs, fieldLayout, objectFields, suggestions, textareas, validationMessages })
  // `locale` is read by no line above: resolveMessageKeys reads the active language itself, outside React, so
  // the memo's only way to know it changed is to depend on it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, schema, stringSchema, autocomplete, checkboxes, optionDependencies, displayingDependencies, fieldChecks, fieldHelp, fieldInputs, fieldLayout, objectFields, suggestions, textareas, validationMessages])
  const presentation = useMemo<FieldPresentation>(() => ({
    hasFeedback: hasFeedback === 'rules' || hasFeedback === 'none' ? hasFeedback : undefined,
    requiredMark: requiredMark === 'optional' || requiredMark === 'hidden' ? requiredMark : undefined,
  }), [hasFeedback, requiredMark])
  const { close: closeDrawerWindow, footerSlot, insideDrawer, setDrawerData } = useDrawerContext()
  // Inside a Card's `brand` frame the title is the brand heading, with the installation line under it.
  const inBrandFrame = useContext(BrandFrameContext)
  // The drawer's footer holds the actions of a form it hosts, locked while a write waits for its event.
  const [awaitingEvent, setAwaitingEvent] = useState(false)

  const { notification } = useApp()
  const { handleAction, isActionLoading } = useHandleAction()

  // A controlled instance so the draft handler can read the live store (incl. values
  // seeded via initialValues but not rendered, e.g. the per-user draft key) — onFinish
  // only yields validated, registered fields.
  const [form] = AntdForm.useForm()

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
  const attention = useFieldAttention({ form, schema: jsonSchema, showFailed: setFailedFields })

  // `submitPost` / `fieldChecks`: the token-less allow-listed post, and what an answer put on
  // screen — a Result instead of the form, an inline Alert above the buttons (useSubmitPost.ts).
  const { alert: submitAlert, checkEnv, posting, result: formResult, submit: postSubmit } = useSubmitPost(form, attention.applyErrors)
  // How the last submit ended when it was not accepted and not a refusal of fields: shown inline.
  const submitFailure = useSubmitFailure()
  // A save the apiserver refused with field causes: shown on its fields (useRefusal.ts).
  const refused = useRefusal({ applyErrors: attention.applyErrors, busy: isActionLoading || reviewing, form, hide: propertiesToHide, onMarked: attention.failed, schema: jsonSchema, showFailed: setFailedFields })
  // The summary lists what is still marked: a field the person has fixed leaves it.
  const stillRefused = {
    also: refused.refusal?.also ?? [],
    fields: (refused.refusal?.fields ?? []).filter(({ path }) => refused.standing.some((each) => each.join('.') === path.join('.'))),
  }

  // Agentiko AgentDraft (Phase 3 gated form-fill): values Agentiko proposes for the create form;
  // the user still reviews and presses Create. Applied imperatively below via setFieldsValue (NOT
  // via initialValues — see that effect for why). Empty/absent when Agentiko isn't driving.
  // `nonce` is bumped by the provider on each NEW draft — the apply effect keys off it so a
  // widget refetch (which recomputes `safeAgentDraft`'s identity) can't re-apply a stale draft.
  const { draft: agentDraft, nonce: draftNonce } = useAgentDraft()

  // Client-side draft persistence (NO backend): a half-finished form is saved to localStorage
  // under the per-form key the RA seeds as `__owner` (username__namespace__name) and resumed on
  // mount — replacing the former blueprint-drafts ConfigMap, so no frontend-entered field touches
  // the backend; the draft lives only in this browser.
  const draftOwner = typeof initialValues?.__owner === 'string' ? initialValues.__owner : undefined
  const draftStorageKey = draftOwner ? `${DRAFT_STORAGE_PREFIX}${draftOwner}` : undefined
  const savedDraft = useMemo<Record<string, unknown>>(() => {
    if (!draftStorageKey) { return {} }
    try {
      const raw = localStorage.getItem(draftStorageKey)
      const parsed: unknown = raw ? JSON.parse(raw) : {}
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }, [draftStorageKey])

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

  // The RESTActions a field's `resourceRefId` can name (see useFieldOptions.ts), and
  // what those fields showed — the labels the Review prints, the closed lists values must be in.
  const [optionRegistry] = useState(createOptionRegistry)
  const formRefs = useMemo(() => ({ deniedRefIds, options: optionRegistry, resourcesRefs }), [deniedRefIds, optionRegistry, resourcesRefs])

  // A field whose options depend on another (`dependencies`) is cleared when the
  // PERSON changes that other field — its value was picked from options the new one no longer
  // yields — and so is whatever depends on it in turn. antd fires onValuesChange for user input
  // only: initial values, a refetch, a resumed draft and an Agentiko draft set fields
  // programmatically and keep every value they set, dependent ones included.
  const dependencies = useMemo(() => collectDependencies(jsonSchema).dependencies, [jsonSchema])
  const onValuesChange = (changed: unknown) => {
    refused.edited(changed)
    if (!dependencies.length) { return }
    for (const path of dependentsToClear(dependencies, changed, (at) => form.getFieldValue(at) as unknown)) {
      form.setFieldValue(path, undefined)
    }
  }

  // Filter the Agentiko draft to the form's REAL field names (top-level schema properties). The model
  // is told to use exact field names, but an invented or "closest-match" key would otherwise be held in
  // the form store by setFieldsValue while the chip still claims "drafted the form" — a value landing
  // nowhere. Apply only keys that are actual fields, so the draft can't mis-fill or silently vanish.
  //
  // AND NEVER A HIDDEN FIELD. `propertiesToHide` removes a property from the rendered form
  // (SchemaForm `hide`), so a value the agent writes there is one the human cannot see, cannot
  // correct, and does not know it is approving when they press submit. The whole premise of
  // agent-fills-human-submits is that the human reviews what was filled; a field they were never
  // shown is outside that review by construction. Dropped silently rather than refused: the
  // model is not told which fields are hidden, so writing one is a mistake to absorb, not an
  // attack to report — and the remaining fields still fill correctly. A SECRET field is dropped
  // too (see secretPaths above): the agent never supplies a credential.
  const safeAgentDraft = useMemo<Record<string, unknown> | undefined>(
    () => {
      const narrowed = narrowAgentDraft(agentDraft, jsonSchema?.properties, propertiesToHide)
      if (!narrowed) { return narrowed }
      // …and a field `displayingDependencies` would keep hidden once the draft lands: the person
      // could not see what the agent wrote there, so it is not written.
      const landed = { ...(jsonSchema ? getDefaultsFromSchema(jsonSchema) : {}), ...initialValues, ...savedDraft, ...narrowed }
      return omitSecretPaths(omitPaths(narrowed, hiddenPaths(jsonSchema, landed)), secretPaths)
    },
    [agentDraft, jsonSchema, propertiesToHide, secretPaths, initialValues, savedDraft],
  )

  // Effective initial values = schema defaults < explicit initialValues < the resumed localStorage
  // draft < the Agentiko draft — the SAME object handed to <AntdForm initialValues> below. Factored
  // out so the pristine check compares against exactly what the form was seeded with.
  const effectiveInitialValues = useMemo<Record<string, unknown>>(
    () => {
      const base = jsonSchema
        ? { ...getDefaultsFromSchema(jsonSchema), ...initialValues, ...savedDraft }
        : { ...(initialValues ?? {}), ...savedDraft }
      return omitSecretPaths(safeAgentDraft ? { ...base, ...safeAgentDraft } : base, secretPaths)
    },
    [jsonSchema, initialValues, savedDraft, safeAgentDraft, secretPaths],
  )

  // Apply an Agentiko draft IMPERATIVELY. Seeding it through `initialValues` (above) does NOT work
  // for blueprint forms: every schema field <SchemaForm> renders carries its own per-field
  // `initialValue` (the schema default), and antd lets a field's own initialValue WIN over the
  // form-level initialValues — so the draft only landed on fields WITHOUT a default (e.g. namespace)
  // and silently dropped name/region/cidr/…. setFieldsValue overrides per-field defaults AND avoids
  // a remount (so values the user already typed survive), so the Agentiko fills EVERY field it
  // drafted. Fires ONCE per new draft, keyed by the provider's `nonce` (bumped on each
  // prefillForm): `safeAgentDraft` alone is not a safe trigger because a widget refetch replaces
  // the schema identity and recomputes it — re-applying the SAME draft over values the user has
  // edited since (issue #33). The nonce guard keeps a genuinely-new draft applying (even over
  // dirty fields — the user asked Agentiko to fill the form) while refetches are inert.
  const appliedDraftNonceRef = useRef<number | null>(null)
  // key -> the value Agentiko last wrote there. Read at review time to decide which fields carry
  // the "Agentiko" mark; see the accumulation in the apply effect below.
  const agentAuthoredRef = useRef<Record<string, unknown>>({})
  useEffect(() => {
    if (!safeAgentDraft || Object.keys(safeAgentDraft).length === 0) {
      return
    }
    if (appliedDraftNonceRef.current === draftNonce) {
      return
    }
    appliedDraftNonceRef.current = draftNonce
    form.setFieldsValue(safeAgentDraft)
    // ACCUMULATE what the agent has authored, across every prefill in the thread — the provider
    // REPLACES `agentDraft` on each prefillForm while `setFieldsValue` MERGES into the store, so
    // turn 1's values are still in the form but absent from the latest draft. Marking only the
    // latest draft under-marked: fields the agent chose were presented as the human's own, and
    // under-marking is the unsafe direction for a control whose job is to make the difference
    // between review and rubber-stamp. Multi-turn incremental prefill is the designed usage
    // (useAgentikoContext keeps a mounted form's field inventory in the envelope every turn
    // precisely so the model can fill it as the user names things).
    agentAuthoredRef.current = { ...agentAuthoredRef.current, ...safeAgentDraft }
  }, [safeAgentDraft, draftNonce, form])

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
  const lastSeededInitialsRef = useRef(effectiveInitialValues)
  useEffect(() => {
    if (lastSeededInitialsRef.current === effectiveInitialValues) {
      return
    }
    lastSeededInitialsRef.current = effectiveInitialValues
    if (form.isFieldsTouched()) {
      return
    }
    form.setFields(Object.entries(effectiveInitialValues).map(([name, value]) => ({ name, touched: false, value })))
  }, [effectiveInitialValues, form])

  // Live form values (re-renders on any field change). Used only to gate the submit button when
  // `submitDisabledWhenPristine` is set: disabled until at least one field differs from its initial
  // value — so e.g. a version picker still on the installed version can't submit a no-op update.
  // `[]` watches the whole store. The store is partial before fields settle, so DIRTY is defined as
  // "some field has a DEFINED value that differs from its initial" — an absent/undefined value is
  // treated as unchanged (still pristine), which keeps the button disabled until a real change.
  const watchedValues = AntdForm.useWatch([], form) as Record<string, unknown> | undefined
  const submitPristine = useMemo<boolean>(() => {
    if (!submitDisabledWhenPristine) { return false }
    const dirty = !!watchedValues && Object.keys(effectiveInitialValues).some((key) => {
      const current = watchedValues[key]
      return current !== undefined && JSON.stringify(current) !== JSON.stringify(effectiveInitialValues[key])
    })
    return !dirty
  }, [submitDisabledWhenPristine, watchedValues, effectiveInitialValues])
  // The one value both renders read: the inline action bar and the drawer header's.
  const submitBlocked = submitPristine || submitDisabledByData === true

  // A form in a drawer says how many values differ from what it opened with, and its Review lists them
  // old to new (changeModel.ts). The initial values stand in for a field not yet registered.
  const changeInput = { hide: propertiesToHide, initial: effectiveInitialValues, optionLabels: optionRegistry, schema: jsonSchema, secretPaths: widgetSecretPaths }
  const liveChanges = useMemo(
    () => (insideDrawer ? buildChanges({ ...changeInput, values: convertDayjsToISOString({ ...effectiveInitialValues, ...watchedValues }) }) : null),
    // changeInput is rebuilt from the dependencies listed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [insideDrawer, watchedValues, effectiveInitialValues, propertiesToHide, optionRegistry, jsonSchema, widgetSecretPaths],
  )
  const reviewChanges = useMemo(
    () => (insideDrawer && reviewValues ? buildChanges({ ...changeInput, values: { ...effectiveInitialValues, ...reviewValues } }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [insideDrawer, reviewValues, effectiveInitialValues, propertiesToHide, optionRegistry, jsonSchema, widgetSecretPaths],
  )

  /* https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button#form */
  const formId = useId()

  // Tell the page when the Review step is showing, so a wizard Steps can follow it (reviewPhase.ts).
  useEffect(() => {
    setFormReviewing(formId, reviewing)
    return () => { setFormReviewing(formId, false) }
  }, [formId, reviewing])

  // A drawer draws a footer for the form's actions (portaled below), and says in its header when the
  // Review is showing.
  useEffect(() => {
    if (insideDrawer) { setDrawerData({ footer: true, tag: reviewing ? t('app.widgets.form.drawer-review') : undefined }) }
  }, [insideDrawer, reviewing, setDrawerData])

  const allActions = Object.values(actions ?? {}).flat()
  const action = allActions.find(({ id }) => id === submitActionId)

  // Field-conditional submit routing: when `submitActionSelector` is set, the effective submit
  // action is chosen at submit time from the value of the named field (e.g. a "target cluster"
  // Select where "local" posts the blueprint instance and a remote spoke posts a RemoteInstall).
  // Falls back to the selector's `default`, then the static `submitActionId`, then `action`.
  const resolveSubmitAction = (formValues: Record<string, unknown>) => {
    if (submitActionSelector?.field) {
      const rawValue = formValues?.[submitActionSelector.field]
      // The selector field is an enum Select — its value is a string. Non-string values have no
      // mapping and fall through to `default` / `submitActionId`.
      const key = typeof rawValue === 'string' ? rawValue : ''
      const id = submitActionSelector.map?.[key] ?? submitActionSelector.default ?? submitActionId
      const picked = allActions.find((candidate) => candidate.id === id)
      if (picked) { return picked }
    }
    return action
  }

  // "Save draft" — persist the current field values WITHOUT validation to localStorage (NO
  // backend). getFieldsValue(true) returns the entire form store (including values seeded via
  // initialValues that have no rendered field), unlike onFinish which only delivers validated
  // registered fields; we drop the `__owner` key (it IS the storage key, not a field) and write
  // the rest under it, so a half-finished form survives a reload entirely client-side. Offered
  // whenever the CR sets draftActionId (the button gate) and a draft key is present.
  const onDraft = (draftActionId && draftStorageKey)
    ? () => {
      // A secret never goes to browser storage — a resumed draft asks for it again.
      const store = convertDayjsToISOString(form.getFieldsValue(true) as Record<string, unknown>)
      // Nor does a field the person cannot see: a draft holds what the form shows.
      const values = omitSecretPaths(omitPaths(store, hiddenPaths(jsonSchema, store)), secretPaths)
      delete values.__owner
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(values))
        notification.success({ message: t('app.widgets.form.draft-saved'), placement: 'bottomLeft' })
      } catch {
        notification.error({ message: t('app.widgets.form.draft-full'), placement: 'bottomLeft' })
      }
    }
    : undefined

  const onSubmit = async (formValues: Record<string, unknown>) => {
    refused.clear()
    submitFailure.clear()
    // `submitPost`: POST to the allow-listed path; the form stays mounted, disabled, button loading.
    if (submitPost) {
      await postSubmit(submitPost, convertDayjsToISOString(formValues))
      return
    }
    const effectiveAction = resolveSubmitAction(formValues)

    if (!effectiveAction) {
      notification.error({
        description: t('app.widgets.form.no-action', { id: submitActionId }),
        message: t('app.common.actions.error-title'),
        placement: 'bottomLeft',
      })

      return
    }

    if (effectiveAction.type !== 'rest') {
      notification.error({
        // P17: `type !== 'rest'` is a chart-authoring mistake, and the person looking at the form
        // cannot fix it. Tell them the form cannot submit and who can; the detail stays in the
        // console for whoever maintains the chart.
        description: t('app.widgets.form.not-configured'),
        message: t('app.widgets.form.cannot-submit'),
        placement: 'bottomLeft',
      })

      return
    }

    if (effectiveAction.onEventNavigateTo) {
      setAwaitingEvent(true)
    }

    const values = convertDayjsToISOString(formValues)

    // X5: this submit is a `krateo.form.submit` interaction. The SPAN IS NOT STARTED HERE: the
    // dispatcher starts it past the blast-radius confirm, which the contract's boundary excludes.
    // Reaching antd's onFinish means validation passed; a validation failure is unmeasured.
    // The write's confirmation lists what this submit changes, old to new (`confirmation.changes`), from what
    // the form opened with: only the Form knows both.
    // A drawer's Review has just listed old and new for every value, so the confirmation does not list them again.
    const confirmed = insideDrawer && reviewBeforeSubmit ? withoutListedChanges(effectiveAction) : withResolvedChanges(effectiveAction, effectiveInitialValues, values)
    await handleAction(confirmed, resourcesRefs, values, widget, undefined, deniedRefIds, secretPaths, 'form.submit', refused.onRefused, undefined, submitFailure.show)
  }

  // On a validated submit: with review-before-submit on and still editing, capture the
  // values and switch to the in-place Review step instead of submitting. Otherwise submit.
  const onFinish = (formValues: Record<string, unknown>) => {
    if (reviewBeforeSubmit && reviewValues === null) {
      setReviewValues(convertDayjsToISOString(formValues))

      return
    }

    void onSubmit(formValues)
  }

  // What the write the Review will send is, from the action it will run (or the allow-listed post).
  const reviewAction = reviewValues ? resolveSubmitAction(reviewValues) : undefined
  const reviewVerb = reviewVerbOf(submitPost ? 'POST' : resourcesRefs?.items?.find(({ id }) => id === reviewAction?.resourceRefId)?.verb)
  const review = useMemo(
    () => (reviewValues ? buildReview({ agentKeys: agentAuthoredKeys(agentAuthoredRef.current, reviewValues), hide: propertiesToHide, optionLabels: optionRegistry, schema: jsonSchema, secretPaths: widgetSecretPaths, values: reviewValues }) : null),
    [reviewValues, propertiesToHide, optionRegistry, jsonSchema, widgetSecretPaths],
  )
  // A save the cluster refused with field causes while the Review was showing: the errors are on the
  // form's fields (and its outline and action bar), so the person is taken back to them.
  const refusedWhileReviewing = reviewing && !!refused.refusal
  useEffect(() => {
    if (refusedWhileReviewing) { setReviewValues(null) }
  }, [refusedWhileReviewing])

  // "Review · <blueprint or kind>": the schema's own title (a blueprint's), else the kind the action writes.
  const reviewRef = resourcesRefs?.items?.find(({ id }) => id === reviewAction?.resourceRefId)
  const payloadKind = (reviewRef?.payload as { kind?: unknown } | undefined)?.kind
  let reviewSubject: string | undefined
  if (typeof jsonSchema?.title === 'string' && jsonSchema.title.trim()) {
    reviewSubject = jsonSchema.title
  } else if (typeof payloadKind === 'string' && payloadKind.trim()) {
    reviewSubject = payloadKind
  }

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
      <div className={styles.message}>
        <Result
          status='error'
          subTitle={t('app.widgets.form.nothing')}
          title={t('app.common.widget-states.error.title')}
        />
      </div>
    )
  }

  // Exactly one way to submit: `submitPost`, or `actions` with `submitActionId`. Neither leaves the
  // primary button with nothing to do, and both leave it ambiguous, so the CR is refused here,
  // saying which (submitModeProblem). Every CR from before `submitPost` has the second.
  // So is a labelled-options field whose `enum` and `oneOf` disagree (labelledOptions.ts).
  const configProblem = submitModeProblem(widgetData) ?? labelledOptionsProblem(jsonSchema)
  if (configProblem) {
    return (
      <div className={styles.message}>
        <Result status='error' subTitle={configProblem} title={t('app.common.widget-states.error.title')} />
      </div>
    )
  }

  // A `submitPost` response or a `fieldChecks` answer with a `result`: it replaces the form.
  if (formResult) {
    return (
      <div className={styles.form} data-inside-drawer={insideDrawer}>
        <FormResult result={formResult} />
      </div>
    )
  }

  const busy = isActionLoading || posting
  // A form in a drawer keeps its footer while the write is on its way: the primary goes busy, as the Review's does.
  const drawerFooter = insideDrawer && footerSlot && liveChanges
    ? createPortal(
        <DrawerFooter
          attention={<AttentionStatus allFilled={false} fields={attention.fields} left={requiredLeft} onNext={attention.goToNext} refused={attention.allRefused(refused.standing)} />}
          busy={busy}
          buttonConfig={buttonConfig}
          changed={reviewChanges?.changed ?? liveChanges.changed}
          disabled={awaitingEvent || posting}
          form={formId}
          onBack={() => { setReviewValues(null) }}
          onCancel={() => { closeDrawerWindow?.() }}
          onSave={() => { if (reviewValues) { void onSubmit(reviewValues) } }}
          reviewable={!!reviewBeforeSubmit}
          reviewing={reviewing}
          submitDisabled={submitBlocked || awaitingEvent}
        />,
        footerSlot,
      )
  : null

  // The Review stays on screen while it is sent: only its primary button goes busy.
  if (isActionLoading && !reviewing) {
    return (
      <div className={styles.loading}>
        <Spin indicator={<FontAwesomeIcon icon={['fas', 'spinner'] as IconProp} spin />} spinning />
        {drawerFooter}
      </div>
    )
  }

  // If the form is inside a Drawer, buttons are already rendered in the Drawer
  const shouldRenderButtonsInsideForm = !insideDrawer

  let primaryLabel = buttonConfig?.primary?.label || t(reviewVerb === 'update' ? 'app.widgets.form.save' : 'app.widgets.form.create')
  if (busy) { primaryLabel = t(reviewVerb === 'update' ? 'app.widgets.form.saving' : 'app.widgets.form.creating') }

  const reviewButtons = (
    <div className={styles.actionRow}>
      <div className={styles.actionLeft}>
        {review
          ? <Typography.Text className={styles.reviewCounts} data-form-review-counts type='secondary'>{t('app.widgets.form.review-counts', { defaults: review.defaults, set: review.set })}</Typography.Text>
          : null}
      </div>
      <Space>
        <Button disabled={busy} htmlType='button' onClick={() => { setReviewValues(null) }} type='default'>
          {buttonConfig?.reviewBack?.label || t('app.widgets.form.back')}
        </Button>
        <Button
          htmlType='button'
          loading={busy}
          onClick={() => { if (reviewValues) { void onSubmit(reviewValues) } }}
          type='primary'
        >
          {primaryLabel}
        </Button>
      </Space>
    </div>
  )

  const editButtons = (
    <FormExtra
      attention={<AttentionStatus allFilled={frameSummary.allRequiredFilled} changed={frameSummary.changed} fields={attention.fields} left={requiredLeft} onNext={attention.goToNext} refused={attention.allRefused(refused.standing)} />}
      buttonConfig={buttonConfig}
      disabled={posting || undefined}
      form={formId}
      loading={isActionLoading || posting}
      onDraft={onDraft}
      submitDisabled={submitBlocked}
      submitLabel={reviewBeforeSubmit ? (buttonConfig?.review?.label || 'Review →') : undefined}
    />
  )

  // `notice`: an info Alert above the fields, or, with `noticeVariant: text`, a muted line.
  let noticeNode: React.ReactNode = null
  if (typeof notice === 'string' && notice.trim()) {
    noticeNode = noticeVariant === 'text'
      ? <Typography.Paragraph className={styles.noticeText} type='secondary'>{notice}</Typography.Paragraph>
      : <Alert className={styles.notice} showIcon title={notice} type='info' />
  }

  // `notices`: after `notice`, one Alert each, info or (`type: warning`) warning: a title, its
  // paragraphs, and the details text (verbatim, monospace) behind a collapsed Details section.
  const noticesNode = (notices ?? []).filter(({ title }) => typeof title === 'string' && title.trim()).map(({ description, details, title, type }, index) => (
    <Alert
      className={styles.notice}
      data-form-notice={index}
      description={(description?.length || details)
        ? (
          <>
            {description?.map((paragraph, i) => <Typography.Paragraph className={styles.noticeParagraph} key={i}>{paragraph}</Typography.Paragraph>)}
            {details
              ? <Collapse ghost items={[{ children: <pre className={styles.noticeDetails}>{details}</pre>, key: 'details', label: t('app.widgets.alert.details') }]} size='small' />
              : null}
          </>
        )
        : undefined}
      key={index}
      showIcon
      title={title}
      type={type === 'warning' ? 'warning' : 'info'}
    />
  ))

  // A form with a frame (two sections or more, SchemaForm) has a header of its own: the eyebrow and
  // subtitle only where the form or its schema says them, and the slot "Show keys" sits in.
  let frameHeader: React.ReactNode = null
  const heading = typeof title === 'string' ? title.trim() : ''
  const eyebrow = reviewSubject && reviewSubject !== heading ? t(reviewVerb === 'update' ? 'app.widgets.form.eyebrow-edit' : 'app.widgets.form.eyebrow-new', { label: reviewSubject }) : undefined
  const subtitle = typeof jsonSchema?.description === 'string' && jsonSchema.description.trim() ? jsonSchema.description : undefined
  const framed = !!jsonSchema?.properties && formSections(jsonSchema.properties, propertiesToHide ?? [], []).length > 1
  if (framed && !inBrandFrame && !reviewing && (heading || eyebrow || subtitle)) {
    frameHeader = <FormFrameHeader eyebrow={eyebrow} heading={heading} setSlot={setToolsSlot} subtitle={subtitle} />
  }

  const formClass = [styles.form, inBrandFrame && styles.signInForm, framed && !inBrandFrame && styles.formFramed].filter(Boolean).join(' ')

  let footer: React.ReactNode = null
  if (shouldRenderButtonsInsideForm) {
    footer = reviewing ? reviewButtons : editButtons
  }

  return (
    // Inside a Card's `brand` frame the form is the sign-in card's form (styles.signInForm): plain
    // antd fields, no connector rail, the action bar in the flow.
    <div className={formClass} data-inside-drawer={insideDrawer}>
      {/* The form's own heading: it goes with the form when a Result replaces it. */}
      {frameHeader}
      {!frameHeader && typeof title === 'string' && title.trim() && !reviewing ? <FormHeading brand={inBrandFrame} title={title} /> : null}
      {/* What a refused save came to (frames of the Form Field Errors mockup): above the fields. */}
      {refused.refusal && !reviewing && (stillRefused.fields.length > 0 || stillRefused.also.length > 0)
        ? <RefusalAlert onJump={refused.jump} refusal={stillRefused} />
        : null}
      {/* Kept mounted (hidden in review) so "Back to edit" preserves every entered value. */}
      <div ref={fieldsRoot} style={reviewing ? { display: 'none' } : undefined}>
        <AntdForm
          // While a `submitPost` is in flight the fields keep their values and cannot change.
          disabled={posting || disabled}
          form={form}
          id={formId}
          initialValues={effectiveInitialValues}
          layout={layout}
          onFieldsChange={() => { attention.sync() }}
          onFinish={(formValues) => { onFinish(formValues as Record<string, unknown>) }}
          onFinishFailed={({ errorFields }) => {
            refused.clear()
            setFailedFields(errorFields.map(({ name }) => name))
            attention.failed(errorFields.map(({ name }) => name))
            // The first invalid field comes into view, with its message (scrollFailedField.ts), and has focus.
            if (errorFields[0]) { revealFailedField(form, errorFields[0].name) }
          }}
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
                {noticeNode}
                {noticesNode}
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
              <SecretFieldsContext.Provider value={secretRegistry}>
                {items?.map(({ resourceRefId }, index) => {
                  const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
                  return endpoint ? <WidgetRenderer key={`${formId}-${index}`} widgetEndpoint={endpoint} /> : null
                })}
              </SecretFieldsContext.Provider>
            )}
        </AntdForm>
      </div>

      {reviewing && insideDrawer && reviewChanges ? <ChangeReview model={reviewChanges} /> : null}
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
          />
        )
        : null}

      {/* What a `submitPost` response said, inline above the buttons — never a toast. */}
      {submitAlert
        ? <Alert description={submitAlert.description} role='alert' showIcon title={submitAlert.title} type={submitAlert.type} />
        : null}

      {/* A submit the cluster or the network did not accept, directly above the action bar. */}
      {submitFailure.failure ? <SubmitFailureAlert failure={submitFailure.failure} /> : null}

      {/* In a drawer the buttons live in the drawer's footer (portaled), so there is no action bar to draw here. */}
      {footer ? <div className={styles.extra}>{footer}</div> : null}
      {drawerFooter}
    </div>
  )
}

export default Form
