import { Input, Select, type SelectProps } from 'antd'
import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { inputOf, textInputProps, typingProps } from './fieldInputs'
import { TEXTAREA_KEY } from './fieldKeys'
import styles from './Form.module.css'
import { type LabelledOption, labelledOptionsOf } from './labelledOptions'

/** A `textareas` entry on a field (written by fieldConfig.ts): its rows and `fill`, when the CR gives them. */
export const textareaOf = (node: JSONSchema4): { fill?: boolean; rows?: number } | undefined => {
  const raw: unknown = node[TEXTAREA_KEY]
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : undefined
}

const DEFAULT_TEXTAREA_ROWS = 3

/** An enum Select's placeholder: the field's `fieldInputs` placeholder, or "Select…". */
export const selectPlaceholderFor = (node: JSONSchema4): string => inputOf(node).placeholder ?? t('app.widgets.options.select')

/** A text field's Input, with its `fieldInputs` placeholder, type and autocomplete when the CR gives them. */
export const textInputFor = (node: JSONSchema4): React.ReactNode => <Input {...textInputProps(node)} />

/** An option of a Select in the list: its name, and under it why it cannot be chosen when it is disabled with a reason. */
const reasonOption: SelectProps['optionRender'] = (option) => {
  const { reason } = option.data as LabelledOption
  return reason ? <span className={styles.optionChoice}>{option.label}<span className={styles.optionReason}>{reason}</span></span> : option.label
}

/**
 * A labelled Select whose options can carry a `warning` (`optionLabels`): the warning of the chosen option
 * is said under the field, in the warning colour, as a radio card says it on its card. The Form.Item hands
 * it `value` and `onChange`; the rest goes to the Select.
 */
const WarningSelect = ({ options, ...rest }: Omit<SelectProps, 'options'> & { options: LabelledOption[] }): React.ReactNode => {
  const chosen: unknown = rest.value
  const warning = options.find((option) => option.value === chosen)?.warning
  return (
    <>
      <Select {...rest} options={options} />
      {warning ? <span className={styles.optionWarning} role='status'>{warning}</span> : null}
    </>
  )
}

/**
 * The control a field gets from an opt-in presentation, or undefined to fall through to the
 * schema's own (SchemaFields `controlFor`):
 *
 * - LABELLED OPTIONS (labelledOptions.ts): a `oneOf` of `{const, title}` is a closed, searchable
 *   Select showing the titles and holding the consts — the same Select an `enum` gets, with labels.
 * - `textareas`: a string drawn as a multi-line TextArea, `rows` high (3 by default). With `fill` it is also
 *   given the fill layout (Form.module.css `.fillTextarea`): in a form that fills a drawer's body it takes the
 *   height left, and `rows` is then its minimum, kept in `--fill-rows`.
 *
 * Either takes its `fieldInputs` placeholder (fieldInputs.ts); the TextArea its autocomplete,
 * spellCheck and autoCapitalize too.
 */
export const presentationControlFor = (node: JSONSchema4): React.ReactNode => {
  const { placeholder } = inputOf(node)
  const labelled = labelledOptionsOf(node)
  if (labelled) {
    const Control = labelled.some((option) => option.warning) ? WarningSelect : Select
    // An option that cannot be chosen says why, under its name in the list (`disabledReason`).
    const reasons = labelled.some((option) => option.disabled && option.reason) ? { optionRender: reasonOption } : {}
    return <Control allowClear optionFilterProp='label' options={labelled} placeholder={selectPlaceholderFor(node)} showSearch style={{ width: '100%' }} {...reasons} />
  }
  const textarea = textareaOf(node)
  if (textarea) {
    const rows = textarea.rows ?? DEFAULT_TEXTAREA_ROWS
    const fill = textarea.fill === true ? { className: styles.fillTextarea, style: { '--fill-rows': rows } as React.CSSProperties } : {}
    return <Input.TextArea rows={rows} {...typingProps(node)} {...(placeholder ? { placeholder } : {})} {...fill} />
  }
  return undefined
}
