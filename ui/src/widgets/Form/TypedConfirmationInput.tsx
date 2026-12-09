import { Input } from 'antd'
import { useId } from 'react'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { charactersLeft, type TypedConfirmation } from './typedConfirmation'

/**
 * The Form's own confirmation input for `typedConfirmation`, above the action bar: the author's
 * prompt, a required mark, the exact text to type and which button it enables, and, while what is
 * typed is the start of the text, how many characters are left. It is not a form field: its value
 * lives in the Form's submit gate, so it never reaches the payload, a draft or the review.
 */
export const TypedConfirmationInput = ({ action, confirmation, disabled, onChange, value }: {
  /** the label of the button the match enables */
  action: string
  confirmation: TypedConfirmation
  disabled?: boolean | undefined
  onChange: (next: string) => void
  value: string
}): React.ReactNode => {
  useTranslation()
  const id = useId()
  const text = confirmation.text ?? ''
  const left = charactersLeft(text, value)
  return (
    <div className={styles.typedConfirmation}>
      <label className={styles.typedLabel} htmlFor={id}>{confirmation.prompt}<span className={styles.req}> *</span></label>
      <Input
        aria-describedby={`${id}-hint`}
        autoComplete='off'
        className={styles.typedInput}
        disabled={disabled}
        id={id}
        onChange={(event) => { onChange(event.target.value) }}
        spellCheck={false}
        suffix={left === undefined ? undefined : <span className={styles.typedLeft}>{t('app.widgets.form.typed-confirmation-left', { count: left })}</span>}
        value={value}
      />
      <p className={styles.typedHint} id={`${id}-hint`}>{t('app.widgets.form.typed-confirmation-hint', { action, text })}</p>
    </div>
  )
}
