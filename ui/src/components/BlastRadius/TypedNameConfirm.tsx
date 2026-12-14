/**
 * The typed-name field of a confirmation (`confirmation.typeToConfirm`), inside the one write confirmation:
 * the name to type, an input, and, once the person has typed something that is not the name, one line saying so.
 * The OK button is disabled by the dialog's props until it matches (confirmModalProps.ts).
 */
import { Input, Typography } from 'antd'
import { useState } from 'react'

import { type TypedName, typedNameMatches } from '../../hooks/typedName'
import { useTranslation } from '../../i18n'

import styles from './ActionConfirmation.module.css'

const TypedNameConfirm = ({ typed }: { typed: TypedName }) => {
  const { t } = useTranslation()
  const [value, setValue] = useState(typed.value)
  const showMismatch = value.trim() !== '' && !typedNameMatches({ ...typed, value })

  return (
    <div className={styles.typed} data-testid='typed-name-confirm'>
      <label htmlFor='typed-name-confirm-input'>{t('app.common.action-confirmation.type-to-confirm.label', { name: typed.expected })}</label>
      <Input
        aria-describedby='typed-name-confirm-hint'
        autoComplete='off'
        autoFocus
        id='typed-name-confirm-input'
        onChange={(event) => {
          typed.value = event.target.value
          setValue(event.target.value)
          typed.refresh?.()
        }}
        placeholder={typed.expected}
        status={showMismatch ? 'error' : undefined}
        value={value}
      />
      <Typography.Text id='typed-name-confirm-hint' role={showMismatch ? 'alert' : undefined} type={showMismatch ? 'danger' : 'secondary'}>
        {showMismatch ? t('app.common.action-confirmation.type-to-confirm.mismatch', { name: typed.expected }) : t('app.common.action-confirmation.type-to-confirm.hint')}
      </Typography.Text>
    </div>
  )
}

export default TypedNameConfirm
