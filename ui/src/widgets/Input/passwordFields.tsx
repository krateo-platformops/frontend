import { Button, Form, type FormItemProps, Input as AntdInput, Space } from 'antd'
import { useEffect, useId, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import { generatePassword } from './generatePassword'

/**
 * The two things a password field can be given beyond its masked box, shared by the Input widget and a
 * schema Form's password field (`fieldInputs`: `generate`, `confirm`).
 *
 * `generate`: a Generate button that fills the field with a password from the browser's crypto source and
 * shows it, so it can be read out before it is hidden again.
 * `confirm`: a second field under the first. What is typed in it is kept here and is never a value of the
 * Form: it has no `name`, so it is not submitted, drafted or shown in a review.
 */

/**
 * The password input of a `generate` field: the masked box with a Show toggle, and a Generate button that
 * fills it with a password and shows it. The Form hands it `value` and `onChange`, as it does an antd Input.
 */
export const GeneratingPassword = ({ disabled, id, onChange, onGenerate, placeholder, size, value }: {
  disabled?: boolean | undefined
  id?: string
  onChange?: (value: string) => void
  /** the password just made, so the field that confirms it can be filled alike */
  onGenerate: (value: string) => void
  placeholder?: string | undefined
  size?: 'large' | 'middle' | 'small' | undefined
  value?: string
}) => {
  useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <Space.Compact block>
      <AntdInput.Password
        autoComplete='new-password'
        disabled={disabled}
        id={id}
        onChange={(event) => { onChange?.(event.target.value) }}
        placeholder={placeholder}
        size={size}
        value={value}
        visibilityToggle={{ onVisibleChange: setVisible, visible }}
      />
      <Button
        disabled={disabled}
        htmlType='button'
        onClick={() => {
          const made = generatePassword()
          onChange?.(made)
          onGenerate(made)
          setVisible(true)
        }}
        size={size}
      >
        {t('app.widgets.input.generate')}
      </Button>
    </Space.Compact>
  )
}

/** A field's path in the Form: its name, or the names of the objects it sits in and its own. */
export type FieldName = string | readonly (number | string)[]

/**
 * What a `confirm` field keeps: the text of the second field, whether it differs from the first, and the
 * rule that holds the first to it. `name` is the first field's path in the enclosing Form; without a Form
 * or a name there is nothing to compare.
 */
export const usePasswordConfirmation = (name: FieldName | undefined, enabled: boolean) => {
  useTranslation()
  const form = Form.useFormInstance() as ReturnType<typeof Form.useFormInstance> | undefined
  const [confirmValue, setConfirmValue] = useState('')
  const held = Form.useWatch((name ?? '') as string, form) as string | undefined
  // The path is an array in a schema Form, new on every render: it is compared by what it says.
  const path = JSON.stringify(name)
  useEffect(() => {
    const field = path ? (JSON.parse(path) as FieldName) : undefined
    if (enabled && field && form?.isFieldTouched(field)) { void form.validateFields([field]).catch(() => undefined) }
  }, [enabled, confirmValue, form, path])
  // A Reset puts the first field back to untouched and empty: the second goes with it, so the pair is never
  // left half cleared. Emptying the first by hand leaves it touched, so that keeps what was typed below.
  useEffect(() => {
    const field = path ? (JSON.parse(path) as FieldName) : undefined
    if (enabled && field && (held ?? '') === '' && !form?.isFieldTouched(field)) { setConfirmValue('') }
  }, [enabled, form, held, path])
  const mismatch = enabled && confirmValue !== '' && confirmValue !== (held ?? '')
  const rule = enabled
    ? { validator: (_: unknown, value: unknown) => ((value ?? '') === confirmValue ? Promise.resolve() : Promise.reject(new Error(t('app.widgets.input.confirm-mismatch')))) }
    : undefined
  return { confirmValue, mismatch, rule, setConfirmValue }
}

/** The second field of a `confirm` password: a nameless Form.Item, so its text is not a value of the Form. */
export const PasswordConfirmationItem = ({ disabled, itemProps, label, mismatch, onChange, size, value }: {
  disabled?: boolean | undefined
  /** how the enclosing form lays its fields out (a schema Form stacks the label over the control) */
  itemProps?: Pick<FormItemProps, 'className' | 'colon' | 'labelCol' | 'wrapperCol'>
  /** the label, when the enclosing form draws its labels itself (a schema Form's header: weight, required mark); default "Confirm password" */
  label?: React.ReactNode
  mismatch: boolean
  onChange: (value: string) => void
  size?: 'large' | 'middle' | 'small' | undefined
  value: string
}) => {
  useTranslation()
  const id = useId()
  return (
    <Form.Item {...itemProps} htmlFor={id} label={label ?? t('app.widgets.input.confirm-label')} validateStatus={mismatch ? 'error' : undefined}>
      <AntdInput.Password autoComplete='new-password' disabled={disabled} id={id} onChange={(event) => { onChange(event.target.value) }} size={size} value={value} />
    </Form.Item>
  )
}
