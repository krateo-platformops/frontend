import { Button, Form, Input as AntdInput, Space } from 'antd'
import { useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { t, useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { useRegisterSecretField } from '../Form/secretFieldsRegistry'

import { generatePassword } from './generatePassword'
import type { Input as WidgetType } from './Input.type'

export type InputWidgetData = WidgetType['spec']['widgetData']

/**
 * The password input of a `generate` field: the masked box with a Show toggle, and a Generate button that
 * fills it with a password and shows it, so the person can read it out before it is hidden again. The Form
 * hands it `value` and `onChange`, as it does an antd Input.
 */
const GeneratingPassword = ({ disabled, id, onChange, onGenerate, placeholder, size, value }: {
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

/**
 * Faithful wrapper of antd `Input`. Two modes:
 *  • default — a `Form.Item` control bound by `name`, for use inside a `Form`.
 *  • `queryParam` set — a STANDALONE, URL-query-bound SEARCH box (antd `Input.Search`,
 *    no Form context). Submitting (Enter or the search button) writes `?<queryParam>=`
 *    into the URL — the same URL→extras channel Select/RangePicker use — so a data source
 *    can filter SERVER-SIDE in its RESTAction jq (e.g. reading `.q`). Clearing the box (the
 *    allowClear ✕ or deleting the text) removes the param. The `key` ties the uncontrolled
 *    box to the committed value so deep links / back-forward reflect in the field.
 */
/** How long typing must pause before `commitWhileTyping` commits what is in the box. */
export const LIVE_COMMIT_PAUSE_MS = 300

/**
 * The search box of `commitWhileTyping`: what is typed is committed to the URL once the person pauses
 * (not on every key), at once on Enter or the search button, and at once when the box is emptied. The
 * box keeps its own text, so a commit that changes the URL does not remount it and take its focus; it
 * follows the URL only when the URL changed from outside (Back, a link), never to its own commit.
 */
const LiveSearchBox = ({ allowClear, commit, committed, disabled, maxLength, placeholder, size }: {
  allowClear?: boolean | undefined
  /** `replace`: the commit rewrites the history entry instead of adding one per pause */
  commit: (next: string, replace: boolean) => void
  committed: string
  disabled?: boolean | undefined
  maxLength?: number | undefined
  placeholder?: string | undefined
  size?: 'large' | 'middle' | 'small' | undefined
}) => {
  const [text, setText] = useState(committed)
  const last = useRef(committed.trim())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stop = () => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = undefined
    }
  }

  // The URL moved on its own: show it.
  useEffect(() => {
    if (committed.trim() !== last.current) {
      stop()
      last.current = committed.trim()
      setText(committed)
    }
  }, [committed])
  useEffect(() => stop, [])

  const send = (next: string, replace: boolean) => {
    stop()
    const trimmed = next.trim()
    if (trimmed === last.current) { return }
    last.current = trimmed
    commit(trimmed, replace)
  }

  return (
    <AntdInput.Search
      allowClear={allowClear}
      disabled={disabled}
      maxLength={maxLength}
      onChange={(event) => {
        const next = event.target.value
        setText(next)
        stop()
        if (next) {
          timer.current = setTimeout(() => { send(next, true) }, LIVE_COMMIT_PAUSE_MS)
        } else {
          send('', false)
        }
      }}
      onSearch={(next) => { send(next, false) }}
      placeholder={placeholder}
      size={size}
      style={{ maxWidth: 380 }}
      value={text}
    />
  )
}

const Input = ({ uid, widgetData }: WidgetProps<InputWidgetData>) => {
  const { allowClear, commitWhileTyping, confirm, defaultValue, disabled, generate, label, maxLength, name, placeholder, queryParam, required, size, type } = widgetData
  const [searchParams, setSearchParams] = useSearchParams()
  // A password field is a SECRET of the enclosing composable Form: registered so the Form keeps it
  // out of drafts, the review, /jq and the audit (see Form/secretFieldsRegistry.ts), and never
  // prefilled — neither from `defaultValue` nor from the Form's initialValues.
  const isSecret = type === 'password' && !queryParam
  useRegisterSecretField(isSecret && name ? [name] : undefined)
  const form = Form.useFormInstance() as ReturnType<typeof Form.useFormInstance> | undefined
  useEffect(() => {
    if (isSecret && name && form && !form.isFieldTouched(name)) {
      form.setFieldValue(name, undefined)
    }
  }, [form, isSecret, name])

  // `generate` and `confirm` belong to a password: the confirmation is what the person typed a second
  // time, kept here and never a value of the Form (so it is not submitted, drafted or reviewed).
  const offersGenerate = isSecret && generate === true
  const asksConfirm = isSecret && confirm === true
  const [confirmValue, setConfirmValue] = useState('')
  const confirmId = useId()
  const held = Form.useWatch(name ?? '', form) as unknown
  useTranslation()
  useEffect(() => {
    if (asksConfirm && name && form?.isFieldTouched(name)) { void form.validateFields([name]).catch(() => undefined) }
  }, [asksConfirm, confirmValue, form, name])

  if (queryParam) {
    const committed = searchParams.get(queryParam) ?? ''
    const commit = (next: string, replace = false) => {
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev)
        const trimmed = next.trim()
        if (trimmed) {
          params.set(queryParam, trimmed)
        } else {
          params.delete(queryParam)
        }
        return params
      }, { replace })
    }

    if (commitWhileTyping) {
      return <LiveSearchBox allowClear={allowClear} commit={commit} committed={committed} disabled={disabled} key={uid} maxLength={maxLength} placeholder={placeholder} size={size} />
    }

    return (
      <AntdInput.Search
        allowClear={allowClear}
        defaultValue={committed}
        disabled={disabled}
        key={`${uid}-${committed}`}
        maxLength={maxLength}
        // Clearing (✕ or deleting all text) resets the filter immediately; typing does NOT
        // refetch — only submit (Enter / the search button → onSearch) commits a query.
        onChange={(event) => { if (!event.target.value) { commit('') } }}
        onSearch={(next) => { commit(next) }}
        placeholder={placeholder}
        size={size}
        // A query-bound search box is a list FILTER, not a form field — cap its width so it
        // doesn't grow full-width and force its toolbar Flex to wrap onto a second row
        // (issues #79 / #75). Mirrors the old PageSearch max-width:360 cap; the parent Flex's
        // `justify` positions it (e.g. space-between → chips left, search right).
        style={{ maxWidth: 380 }}
      />
    )
  }

  const mismatch = asksConfirm && confirmValue !== '' && confirmValue !== ((held as string | undefined) ?? '')
  const rules = [
    ...(required ? [{ message: `${label ?? name} is required`, required: true }] : []),
    ...(asksConfirm ? [{ validator: (_: unknown, value: unknown) => ((value ?? '') === confirmValue ? Promise.resolve() : Promise.reject(new Error(t('app.widgets.input.confirm-mismatch')))) }] : []),
  ]
  const control = offersGenerate
    ? <GeneratingPassword disabled={disabled} onGenerate={setConfirmValue} placeholder={placeholder} size={size} />
    : (
      <AntdInput
        allowClear={allowClear}
        autoComplete={isSecret ? 'new-password' : undefined}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        size={size}
        type={type}
      />
    )

  return (
    <>
      <Form.Item
        initialValue={isSecret ? undefined : defaultValue}
        key={uid}
        label={label}
        name={name}
        rules={rules.length ? rules : undefined}
      >
        {control}
      </Form.Item>
      {asksConfirm
        ? (
          <Form.Item htmlFor={confirmId} label={t('app.widgets.input.confirm-label')} validateStatus={mismatch ? 'error' : undefined}>
            <AntdInput.Password autoComplete='new-password' disabled={disabled} id={confirmId} onChange={(event) => { setConfirmValue(event.target.value) }} size={size} value={confirmValue} />
          </Form.Item>
        )
        : null}
    </>
  )
}

export default Input
