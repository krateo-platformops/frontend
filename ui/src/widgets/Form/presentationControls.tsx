import { Input, Select, type SelectProps } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useEffect } from 'react'

import { t } from '../../i18n'

import { CHOSEN_LABEL_PROP, describedOption, filterDescribed } from './describedOptions'
import { inputOf, textInputProps, typingProps } from './fieldInputs'
import { TEXTAREA_KEY } from './fieldKeys'
import styles from './Form.module.css'
import { choiceLabelRender, isGone } from './goneChoice'
import { groupedOptions, type LabelledOption, labelledOptionsOf } from './labelledOptions'

/** A `textareas` entry on a field (written by fieldConfig.ts): its rows and `fill`, when the CR gives them. */
export const textareaOf = (node: JSONSchema4): { fill?: boolean; maxRows?: number; rows?: number } | undefined => {
  const raw: unknown = node[TEXTAREA_KEY]
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : undefined
}

const DEFAULT_TEXTAREA_ROWS = 3

/** How a TextArea without `fill` grows: from `rows`, up to `maxRows` when the author gave one. */
const growth = (rows: number, maxRows?: number): { maxRows?: number; minRows: number } => (
  maxRows === undefined ? { minRows: rows } : { maxRows: Math.max(maxRows, rows), minRows: rows }
)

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
 * A closed choice with exactly one option, and that one can be chosen, is not asked: it is said as text (its name, and under it its
 * `description`), and the field holds its value. Nothing is left to open, and nothing can be changed.
 */
const OnlyChoice = ({ onChange, option, value }: { onChange?: (value: string | undefined) => void; option: LabelledOption; value?: unknown }): React.ReactNode => {
  // Only an empty field is given the one choice: a value it already holds is not replaced without a word.
  const gone = isGone([option.value], value)
  useEffect(() => {
    if (!gone && value !== option.value) { onChange?.(option.value) }
  }, [gone, onChange, option.value, value])
  if (gone) {
    return <Select allowClear labelRender={choiceLabelRender([option.value])} onChange={onChange} options={[{ label: option.label, value: option.value }]} style={{ width: '100%' }} value={value as string} />
  }
  return (
    <span className={styles.optionChoice}>
      <span>{option.label}</span>
      {option.description ? <span className={styles.optionReason}>{option.description}</span> : null}
    </span>
  )
}

/**
 * A labelled Select whose options can carry a `warning` (`optionLabels`): the warning of the chosen option
 * is said under the field, in the warning colour, as a radio card says it on its card. The Form.Item hands
 * it `value` and `onChange`; the rest goes to the Select.
 */
const WarningSelect = ({ labelled, ...rest }: SelectProps & { labelled: LabelledOption[] }): React.ReactNode => {
  const chosen: unknown = rest.value
  const warning = labelled.find((option) => option.value === chosen)?.warning
  return (
    <>
      <Select {...rest} />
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
 * - `textareas`: a string drawn as a multi-line TextArea, at least `rows` high (3 by default), growing with its text up to `maxRows`
 *   (no limit when absent). With `fill` it is also
 *   given the fill layout (Form.module.css `.fillTextarea`): in a form that fills a drawer's body it takes the
 *   height left, and `rows` is then its minimum, kept in `--fill-rows`.
 *
 * Either takes its `fieldInputs` placeholder (fieldInputs.ts); the TextArea its autocomplete,
 * spellCheck and autoCapitalize too.
 */
export const presentationControlFor = (node: JSONSchema4): React.ReactNode => {
  const { placeholder } = inputOf(node)
  const labelled = labelledOptionsOf(node)
  if (labelled?.length === 1 && !labelled[0].disabled) { return <OnlyChoice option={labelled[0]} /> }
  if (labelled) {
    const warned = labelled.some((option) => option.warning)
    // An option that cannot be chosen says why, under its name in the list (`disabledReason`).
    const reasons = labelled.some((option) => option.disabled && option.reason) ? { optionRender: reasonOption } : {}
    const listed = groupedOptions(labelled).map((entry) => ('options' in entry ? { ...entry, options: entry.options.map((each) => describedOption(each)) } : describedOption(entry))) as SelectProps['options']
    const props = { allowClear: true, filterOption: filterDescribed, labelRender: choiceLabelRender(labelled.map((option) => option.value)), optionLabelProp: CHOSEN_LABEL_PROP, options: listed, placeholder: selectPlaceholderFor(node), showSearch: true, style: { width: '100%' }, ...reasons }
    return warned ? <WarningSelect labelled={labelled} {...props} /> : <Select {...props} />
  }
  const textarea = textareaOf(node)
  if (textarea) {
    const rows = textarea.rows ?? DEFAULT_TEXTAREA_ROWS
    // With `fill` the box takes the height left in its container; any other grows with its text: `rows` is its smallest
    // height, `maxRows` (never below `rows`) the largest, and with none it shows all of its text.
    const fill = textarea.fill === true ? { className: styles.fillTextarea, style: { '--fill-rows': rows } as React.CSSProperties } : { autoSize: growth(rows, textarea.maxRows) }
    return <Input.TextArea rows={rows} {...typingProps(node)} {...(placeholder ? { placeholder } : {})} {...fill} />
  }
  return undefined
}
