import { useContext, useEffect, useState } from 'react'

import { createFieldLabelRegistry } from './fieldLabels'
import { FormRefsContext } from './useFieldOptions'

/**
 * A field widget composed into a Form (Radio, Input, ColorPicker ...) tells the Form the label it
 * shows, under the name its `Form.Item` is bound to, while it is mounted. The unsaved-changes bar,
 * the drawer footer and the Review then name the field by that label (already translated), not by
 * its key. Outside a Form there is no registry and nothing happens; a widget with no label
 * registers nothing, and the key said as words stands in.
 */
export const useRegisterFieldLabel = (name: string | readonly (string | number)[] | undefined, label: string | undefined): void => {
  const { fieldLabels } = useContext(FormRefsContext)
  // The path is held as a string, so a `name` that is a fresh array each render does not re-register.
  const key = name === undefined || name === '' ? undefined : JSON.stringify(typeof name === 'string' ? [name] : name)
  useEffect(() => {
    if (!fieldLabels || !label || key === undefined) { return undefined }
    return fieldLabels.register(JSON.parse(key) as (string | number)[], label)
  }, [fieldLabels, label, key])
}

/**
 * The Form's registry, and a counter that moves whenever a label is registered or removed. The bar,
 * the drawer footer and the Review read the registry while rendering, but the composed widgets
 * register in effects, after those first rendered; the counter, a dependency of their memos, is what
 * makes them compute again (it is read for nothing else).
 */
export const useFieldLabelRegistry = () => {
  const [fieldLabelsVersion, setFieldLabelsVersion] = useState(0)
  const [fieldLabels] = useState(() => createFieldLabelRegistry(() => { setFieldLabelsVersion((version) => version + 1) }))
  return { fieldLabels, fieldLabelsVersion }
}
