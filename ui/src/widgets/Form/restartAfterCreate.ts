import type { FormInstance } from 'antd'
import { useRef } from 'react'

import { omitSecretPaths, type SecretPath } from '../../utils/secretFields'

import { getDefaultsFromSchema } from './utils'

/**
 * A form that creates something and stays open starts again once its write was accepted: what was sent is not carried into the next
 * write. It does so only when EVERY write the action sends creates (POST, each op of a set included). A form that saves or edits
 * something (PUT, PATCH, or a set that holds one) keeps its values, they are what is saved; so does one whose write is not known.
 * A refused or half-written set never gets here: the Form calls this only once every write was accepted.
 */
export const createsOnly = (
  action: object | undefined,
  refs: { items?: ReadonlyArray<{ id: string; verb?: string }> } | undefined,
): boolean => {
  const one = action as { resourceRefId?: string; ops?: ReadonlyArray<{ resourceRefId: string }>; target?: { verb?: string }; method?: string } | undefined
  const verbOf = (refId: string | undefined): string | undefined => refs?.items?.find((item) => item.id === refId)?.verb
  const verbs = one?.ops ? one.ops.map((op) => verbOf(op.resourceRefId)) : [one?.resourceRefId === undefined ? (one?.target?.verb ?? one?.method) : verbOf(one.resourceRefId)]
  return verbs.every((verb) => verb === 'POST')
}

/**
 * The form's starting values again, when `creates`: the schema's defaults and the answer's `initialValues` (the newest one: a write that
 * created what the form shows has been read again already), minus the secrets. A field nothing seeds is emptied. A saved draft and an
 * agent draft are not part of them, so they do not come back.
 */
export const useStartAgain = (
  form: FormInstance,
  now: { initialValues?: Record<string, unknown>; jsonSchema?: Parameters<typeof getDefaultsFromSchema>[0]; secretPaths: SecretPath[] },
  /** What the Form does first once a write was accepted (it forgets its saved draft). */
  first: () => void,
): ((action: object | undefined, refs: Parameters<typeof createsOnly>[1]) => void) => {
  const latest = useRef(now)
  latest.current = now
  return (action, refs) => {
    first()
    if (!createsOnly(action, refs)) { return }
    const { initialValues, jsonSchema, secretPaths } = latest.current
    const starting = omitSecretPaths({ ...(jsonSchema ? getDefaultsFromSchema(jsonSchema) : {}), ...initialValues }, secretPaths)
    form.resetFields()
    const names = new Set([...Object.keys(form.getFieldsValue(true) as Record<string, unknown>), ...Object.keys(starting)])
    form.setFields([...names].map((name) => ({ errors: [], name, touched: false, value: starting[name] })))
  }
}

/** Once a save was accepted, no secret stays in its field: what was typed is stored, and the field is empty as on opening. */
export const emptySecrets = (form: FormInstance, secretPaths: readonly SecretPath[]): void => {
  const held = form.getFieldsValue(true) as Record<string, unknown>
  const emptied = omitSecretPaths(held, secretPaths)
  form.setFields(Object.keys(held).filter((name) => emptied[name] !== held[name]).map((name) => ({ name, touched: false, value: emptied[name] })))
}
