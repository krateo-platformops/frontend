import { Form as AntdForm, Input } from 'antd'
import type { FormItemProps } from 'antd'

import { t } from '../../i18n'
import { type FieldName, GeneratingPassword, PasswordConfirmationItem, usePasswordConfirmation } from '../Input/passwordFields'

import type { PasswordInput } from './fieldInputs'
import { fieldHeader, useMarks } from './fieldPresentation'
import styles from './Form.module.css'

/**
 * A schema Form's password field that was given `generate` and/or `confirm` in `fieldInputs`: the field as
 * the form builds it, with a Generate button and/or a second field under it. Both come from the Input
 * widget (Input/passwordFields.tsx), so the two draw and behave alike. The second field has no name, so what
 * is typed in it is not a value of the form: it is not submitted, saved in a draft or shown in the review.
 *
 * The second field sits in the first one's `extra`, under its input and in its column, wherever the form's
 * rows put the password. Its label is a field header like the others: the same weight, and the required mark
 * the password has.
 */
export const SecretPasswordItem = ({ confirm, generate, isRequired, item, path }: PasswordInput & { isRequired: boolean; item: FormItemProps; path: FieldName }) => {
  const { confirmValue, mismatch, rule, setConfirmValue } = usePasswordConfirmation(path, confirm === true)
  const marks = useMarks()
  const rules = [...(item.rules ?? []), ...(rule ? [rule] : [])]
  const second = confirm
    ? <PasswordConfirmationItem itemProps={{ className: styles.confirmField, colon: false, labelCol: { span: 24 }, wrapperCol: { span: 24 } }} label={fieldHeader('confirm', { title: t('app.widgets.input.confirm-label') }, isRequired, marks)} mismatch={mismatch} onChange={setConfirmValue} value={confirmValue} />
    : null
  return (
    <AntdForm.Item {...item} extra={second ? <>{item.extra}{second}</> : item.extra} rules={rules.length ? rules : undefined}>
      {generate ? <GeneratingPassword onGenerate={setConfirmValue} /> : <Input.Password autoComplete='new-password' />}
    </AntdForm.Item>
  )
}
