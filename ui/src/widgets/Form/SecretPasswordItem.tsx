import { Form as AntdForm, Input } from 'antd'
import type { FormItemProps } from 'antd'

import { type FieldName, GeneratingPassword, PasswordConfirmationItem, usePasswordConfirmation } from '../Input/passwordFields'

import type { PasswordInput } from './fieldInputs'

/**
 * A schema Form's password field that was given `generate` and/or `confirm` in `fieldInputs`: the field as
 * the form builds it, with a Generate button and/or a second field under it. Both come from the Input
 * widget (Input/passwordFields.tsx), so the two draw and behave alike. The second field has no name, so what
 * is typed in it is not a value of the form: it is not submitted, saved in a draft or shown in the review.
 */
export const SecretPasswordItem = ({ confirm, generate, item, path }: PasswordInput & { item: FormItemProps; path: FieldName }) => {
  const { confirmValue, mismatch, rule, setConfirmValue } = usePasswordConfirmation(path, confirm === true)
  const rules = [...(item.rules ?? []), ...(rule ? [rule] : [])]
  // Two siblings, not one wrapper: the form's rows lay their fields out on shared tracks (`.pairRow`), and the
  // second field takes the next place like any field of the form.
  return (
    <>
      <AntdForm.Item {...item} rules={rules.length ? rules : undefined}>
        {generate ? <GeneratingPassword onGenerate={setConfirmValue} /> : <Input.Password autoComplete='new-password' />}
      </AntdForm.Item>
      {confirm ? <PasswordConfirmationItem itemProps={{ className: item.className, colon: item.colon, labelCol: item.labelCol, wrapperCol: item.wrapperCol }} mismatch={mismatch} onChange={setConfirmValue} value={confirmValue} /> : null}
    </>
  )
}
