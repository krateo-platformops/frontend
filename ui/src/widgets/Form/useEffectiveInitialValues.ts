import type { FormInstance } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { type RefObject, useEffect, useMemo, useRef } from 'react'

import { omitSecretPaths, type SecretPath } from '../../utils/secretFields'

import { seedValues } from './seedValues'
import { getDefaultsFromSchema, narrowAgentDraft } from './utils'
import { hiddenPaths, omitPaths } from './visibleWhen'

/**
 * The values a form starts from, and how an Agentiko draft lands in it. Moved out of Form.tsx unchanged (a pure move: Form.tsx is at its line limit).
 * Returns the effective initial values (schema defaults < explicit initialValues (the defaults kept inside an object on a create, seedValues.ts) < the resumed local draft < the Agentiko draft, secrets removed)
 * and the keys Agentiko has written, which the Review marks.
 */
export const useEffectiveInitialValues = ({ agentDraft, deepDefaults, draftFilled, draftNonce, form, initialValues, jsonSchema, propertiesToHide, savedDraft, secretPaths }: {
  agentDraft: Record<string, unknown> | null | undefined
  /** a create: the schema's defaults are kept inside an object the initial values carry (seedValues.ts); an edit: they are not */
  deepDefaults: boolean
  draftFilled: RefObject<boolean>
  draftNonce: number
  form: FormInstance
  initialValues: Record<string, unknown> | undefined
  jsonSchema: JSONSchema4 | undefined
  propertiesToHide: string[] | undefined
  savedDraft: Record<string, unknown>
  secretPaths: SecretPath[]
}): { agentAuthoredRef: RefObject<Record<string, unknown>>; effectiveInitialValues: Record<string, unknown> } => {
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
      const landed = { ...seedValues(jsonSchema ? getDefaultsFromSchema(jsonSchema) : {}, initialValues ?? {}, deepDefaults), ...savedDraft, ...narrowed }
      return omitSecretPaths(omitPaths(narrowed, hiddenPaths(jsonSchema, landed)), secretPaths)
    },
    [agentDraft, deepDefaults, jsonSchema, propertiesToHide, secretPaths, initialValues, savedDraft],
  )

  // Effective initial values = schema defaults < explicit initialValues < the resumed localStorage
  // draft < the Agentiko draft — the SAME object handed to <AntdForm initialValues> below. Factored
  // out so the pristine check compares against exactly what the form was seeded with.
  const effectiveInitialValues = useMemo<Record<string, unknown>>(
    () => {
      const base = jsonSchema
        ? { ...seedValues(getDefaultsFromSchema(jsonSchema), initialValues ?? {}, deepDefaults), ...savedDraft }
        : { ...(initialValues ?? {}), ...savedDraft }
      return omitSecretPaths(safeAgentDraft ? { ...base, ...safeAgentDraft } : base, secretPaths)
    },
    [deepDefaults, jsonSchema, initialValues, savedDraft, safeAgentDraft, secretPaths],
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
    draftFilled.current = true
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
  }, [safeAgentDraft, draftNonce, draftFilled, form])
  return { agentAuthoredRef, effectiveInitialValues }
}
