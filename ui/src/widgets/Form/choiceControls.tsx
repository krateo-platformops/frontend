import { Button, ConfigProvider, Radio, Segmented, Switch } from 'antd'
import type { SwitchProps } from 'antd'
import type { JSONSchema4 } from 'json-schema'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { goneText, isGone } from './goneChoice'
import { type LabelledOption, labelledOptionsOf } from './labelledOptions'

/** A choice shows as a segmented control with at least this many values… */
const SEGMENTS_MIN = 2
/** …and at most this many… */
const SEGMENTS_MAX = 4
/** …each named in at most this many characters; a longer name needs the room a Select gives it. */
const SEGMENT_LABEL_MAX = 16

export interface Choice { label: string; value: string | number }

/**
 * The values of a closed choice drawn as a segmented control, or undefined when it is a Select:
 * 2 to 4 values AND every label at most 16 characters. An `enum` holding anything but strings and
 * numbers is not one the control can hold. A `oneOf` of `{const, title}` (labelledOptions.ts) is
 * segments too when its options carry no description (those are the radio cards) and none is
 * disabled, grouped or warned about, which a segment cannot say. Its labels, as shown in the
 * language in force, are held to 16 characters: a language with a longer word gets the Select, and the value and payload are the same either way.
 */
export const segmentsOf = (node: JSONSchema4): Choice[] | undefined => {
  const labelled = labelledOptionsOf(node)
  if (labelled) {
    if (labelled.length < SEGMENTS_MIN || labelled.length > SEGMENTS_MAX) { return undefined }
    if (labelled.some((option) => option.description || option.disabled || option.group || option.warning)) { return undefined }
    return labelled.every((option) => option.label.length <= SEGMENT_LABEL_MAX) ? labelled.map(({ label, value }) => ({ label, value })) : undefined
  }
  const values = node.enum
  if (!Array.isArray(values)) { return undefined }
  if (values.length < SEGMENTS_MIN || values.length > SEGMENTS_MAX) { return undefined }
  if (!values.every((value): value is string | number => typeof value === 'string' || typeof value === 'number')) { return undefined }
  const choices = values.map((value) => ({ label: String(value), value }))
  return choices.every((choice) => choice.label.length <= SEGMENT_LABEL_MAX) ? choices : undefined
}

/**
 * What follows segments or cards: a sentence when the held value is none of them (nothing is marked, which alone would read as
 * empty), and "Clear", offered on an optional field and always for such a value.
 */
const ClearChoice = ({ allowClear, offered, onClear, value }: { allowClear?: boolean; offered: readonly unknown[]; onClear: () => void; value?: unknown }): React.ReactNode => {
  const gone = isGone(offered, value)
  return (
    <>
      {gone ? <span className={styles.optionWarning} role='status'>{goneText()}</span> : null}
      {gone || (allowClear && value !== undefined && value !== null)
        ? <Button onClick={onClear} size='small' type='link'>{t('app.widgets.form.clear')}</Button>
        : null}
    </>
  )
}

/**
 * A closed choice as segments. Nothing selected is shown as nothing selected (antd's own would
 * mark the first), and an optional one can be cleared, as the Select it replaces could.
 */
export const SegmentedInput = ({ allowClear, choices, id, label, onChange, value }: {
  allowClear?: boolean
  choices: readonly Choice[]
  id?: string
  /** the field's name, which names the group to a screen reader */
  label: string
  onChange?: (next: string | number | undefined) => void
  value?: string | number
}): React.ReactNode => {
  useTranslation()
  // antd's Segmented does not read the form's `disabled` on its own.
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  return (
    <div className={styles.segmented}>
      {/* antd selects the first segment of a `value` it is not given; `null` is a value that names none. */}
      <Segmented<string | number> aria-label={label} disabled={disabled} id={id} onChange={(next) => { onChange?.(next) }} options={[...choices]} value={value ?? (null as unknown as string)} />
      <ClearChoice allowClear={allowClear} offered={choices.map((choice) => choice.value)} onClear={() => { onChange?.(undefined) }} value={value} />
    </div>
  )
}

/** Options that carry a description are cards while there are at most this many; beyond it a Select holds them. */
const CARDS_MAX = 6

/**
 * The options of a closed choice drawn as radio cards, or undefined when it is not one: a labelled
 * `oneOf` (labelledOptions.ts) of 2 to 6 options in which EVERY option carries a `description`, so
 * what each choice means is read before it is made. Any option without one, or more than 6
 * options, keeps the Select. Meaning is only ever taken from an option's own `description`, never
 * guessed from the field's prose.
 */
export const cardsOf = (node: JSONSchema4): LabelledOption[] | undefined => {
  const options = labelledOptionsOf(node)
  if (!options || options.length < SEGMENTS_MIN || options.length > CARDS_MAX) { return undefined }
  return options.every((option) => !!option.description) ? options : undefined
}

/** A closed choice as cards: the option's title, then what choosing it means, then what it puts at risk (a `warning`). An optional one can be cleared. */
export const RadioCardsInput = ({ allowClear, id, label, onChange, options, value }: {
  allowClear?: boolean
  id?: string
  /** the field's name, which names the group to a screen reader */
  label: string
  onChange?: (next: string | undefined) => void
  options: readonly LabelledOption[]
  value?: string
}): React.ReactNode => {
  useTranslation()
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  return (
    <div className={styles.choiceCards}>
      <Radio.Group aria-label={label} className={styles.choiceCardList} disabled={disabled} id={id} onChange={(event) => { onChange?.(event.target.value as string) }} value={value ?? null}>
        {options.map((option) => (
          <Radio className={styles.choiceCard} disabled={option.disabled} key={option.value} value={option.value}>
            <span className={styles.choiceCardTitle}>{option.label}</span>
            {option.description ? <span className={styles.choiceCardText}>{option.description}</span> : null}
            {option.warning ? <span className={styles.choiceCardWarning}>{option.warning}</span> : null}
            {option.disabled && option.reason ? <span className={styles.choiceCardReason}>{option.reason}</span> : null}
          </Radio>
        ))}
      </Radio.Group>
      <ClearChoice allowClear={allowClear} offered={options.map((option) => option.value)} onClear={() => { onChange?.(undefined) }} value={value} />
    </div>
  )
}

/** A switch that says its state in words, "On" or "Off", beside it. */
export const StateSwitch = ({ checked, ...rest }: SwitchProps): React.ReactNode => {
  useTranslation()
  return (
    <span className={styles.stateSwitch}>
      <Switch {...rest} checked={!!checked} />
      <span className={styles.stateWord}>{t(checked ? 'app.widgets.form.review-on' : 'app.widgets.form.review-off')}</span>
    </span>
  )
}
