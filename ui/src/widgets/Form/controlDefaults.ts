import type { FormInstance } from 'antd'
import { cloneDeep, get, set } from 'lodash'

import { convertDayjsToISOString } from './formDrafts'

/**
 * What a composed form opened with: its initial values, and the default a control of its own filled in when it was drawn
 * (`defaultValue` of an Input, a Select, a Switch, ...), for a field the initial values say nothing about. The form's Discard puts
 * those back too, so they are no change of the person's. A field somebody has touched is never read here: it counts against the
 * initial values. The controls of a schema's form have no such default: the schema's are in the initial values already.
 */
export const withControlDefaults = (form: FormInstance, initial: Record<string, unknown>): Record<string, unknown> => {
  const filled = form.getFieldsError().filter(({ name }) =>
    get(initial, name) === undefined && !form.isFieldTouched(name) && form.getFieldValue(name) !== undefined)
  if (filled.length === 0) { return initial }
  const opened = cloneDeep(initial)
  filled.forEach(({ name }) => { set(opened, name, form.getFieldValue(name)) })
  return convertDayjsToISOString(opened)
}
