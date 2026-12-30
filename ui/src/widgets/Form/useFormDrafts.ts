import type { FormInstance } from 'antd'
import useApp from 'antd/es/app/useApp'
import type { JSONSchema4 } from 'json-schema'
import { useEffect, useMemo, useRef, useState } from 'react'

import { t } from '../../i18n'
import { omitSecretPaths, type SecretPath } from '../../utils/secretFields'

import { withControlDefaults } from './controlDefaults'
import { changedValues, convertDayjsToISOString, readDraft, removeDraft, type StoredDraft, writeDraft } from './formDrafts'
import { hiddenPaths, omitPaths } from './visibleWhen'

const NO_DRAFT: Record<string, unknown> = {}

interface Args {
  /** `draftActionId` is set: the form offers "Save draft". */
  draftOffered: boolean
  form: FormInstance
  /** The form's key in browser storage (`initialValues.__owner`); none, no draft. */
  owner: string | undefined
  schema: JSONSchema4 | undefined
  secretPaths: readonly SecretPath[]
  /** A result replaced the form: what it held is sent. */
  sent: boolean
}

/**
 * The form's drafts, and what it holds that nothing has kept (mockup "Drafts, leaving, success").
 *
 * The draft saved in this browser comes back when the form opens, announced with its time
 * (`restored`), and "Discard draft" puts the form back as it opens without it. "Save draft" keeps
 * the values, a write the cluster accepted removes the draft; both move the baseline the unsaved
 * count is measured against. While no field has been touched the baseline simply follows the store,
 * so values the form sets for itself (a field's default, options that arrive, a pristine refetch)
 * are never counted as the person's.
 */
export const useFormDrafts = ({ draftOffered, form, owner, schema, secretPaths, sent }: Args) => {
  const { notification } = useApp()
  const stored = useMemo<StoredDraft>(() => readDraft(owner), [owner])
  const [discarded, setDiscarded] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  // When the draft in this browser was last kept: the status line says it beside the buttons.
  const [savedAt, setSavedAt] = useState<number | undefined>(stored.savedAt)

  // Bumped by every change of a field (antd's onFieldsChange), which is what re-measures the form.
  const [edits, setEdits] = useState(0)
  const [baseline, setBaseline] = useState<Record<string, unknown> | null>(null)
  const baselineRef = useRef<Record<string, unknown> | null>(null)
  const snapshot = () => convertDayjsToISOString(form.getFieldsValue(true) as Record<string, unknown>)
  const adopt = (values: Record<string, unknown>) => {
    baselineRef.current = values
    setBaseline(values)
  }
  useEffect(() => {
    if (form.isFieldsTouched()) { return }
    const current = convertDayjsToISOString(form.getFieldsValue(true) as Record<string, unknown>)
    if (JSON.stringify(current) !== JSON.stringify(baselineRef.current)) {
      baselineRef.current = current
      setBaseline(current)
    }
  }, [edits, form])
  // The write was accepted and no field has been touched since: the form holds nothing that could be lost, whatever its store
  // holds now. The form starts again after a write (the next answer re-seeds its starting values, useOpenedWrite), and that
  // re-seed is not an edit: a comparison of values would count it, against the values that were sent, as the person's changes.
  // A field touched afterwards makes the form measurable again.
  const sentRef = useRef(false)
  // `edits` and `baseline` are what re-render on a change; the count itself is read from the store.
  // The baseline is taken before a composed form's own controls have drawn: the default each fills in on its own field (`defaultValue`
  // of an Input, a Slider, ...) raises no change, so it is added to the baseline here, as a field nobody has touched (controlDefaults.ts).
  const measuredAgainst = () => (baselineRef.current ? withControlDefaults(form, baselineRef.current) : null)
  const changedNow = () => (sent || (sentRef.current && !form.isFieldsTouched()) ? 0 : changedValues(snapshot(), measuredAgainst()))
  const changed = useMemo(changedNow, [edits, baseline, sent])

  useEffect(() => {
    if (discarded) { form.resetFields() }
  }, [discarded, form])

  // "Save draft" — persist the current field values WITHOUT validation to localStorage (NO backend).
  // getFieldsValue(true) returns the entire form store (including values seeded via initialValues
  // that have no rendered field), unlike onFinish which only delivers validated registered fields;
  // the `__owner` key IS the storage key, not a field, so it is dropped. True when kept.
  const save = (draftOffered && owner)
    ? () => {
      // A secret never goes to browser storage — a resumed draft asks for it again.
      const store = snapshot()
      // Nor does a field the person cannot see: a draft holds what the form shows.
      const values = omitSecretPaths(omitPaths(store, hiddenPaths(schema, store)), secretPaths)
      delete values.__owner
      const now = Date.now()
      if (!writeDraft(owner, values, now)) {
        notification.error({ message: t('app.widgets.form.draft-full') })
        return false
      }
      notification.success({ message: t('app.widgets.form.draft-saved') })
      setSavedAt(now)
      adopt(snapshot())
      return true
    }
    : undefined

  return {
    changed,
    changedNow,
    /** "Discard draft": the form as it would open without the draft. */
    discard: () => {
      if (owner) { removeDraft(owner) }
      setDiscarded(true)
      setSavedAt(undefined)
    },
    /** A field changed. */
    edited: () => {
      if (sentRef.current && form.isFieldsTouched()) { sentRef.current = false }
      setEdits((count) => count + 1)
    },
    /** The form's starting values were replaced by a new answer while no field is touched: what it holds is the new baseline. */
    rebase: () => { if (!form.isFieldsTouched()) { adopt(snapshot()) } },
    /** The draft the form opened with, announced above the fields until it is discarded or sent. */
    restored: !discarded && !submitted && Object.keys(stored.values).length > 0 ? stored : undefined,
    save,
    savedAt,
    /** What the form opens with from the draft. */
    seed: discarded ? NO_DRAFT : stored.values,
    snapshot,
    /** The write was accepted: what the form holds is sent, so its draft goes and leaving is not asked about. */
    succeeded: () => {
      if (owner) { removeDraft(owner) }
      setSubmitted(true)
      setSavedAt(undefined)
      sentRef.current = true
      adopt(snapshot())
    },
  }
}
