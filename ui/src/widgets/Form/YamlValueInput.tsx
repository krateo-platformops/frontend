import { ConfigProvider, Form as AntdForm, Input } from 'antd'
import type { Rule } from 'antd/es/form'
import { dump, load, YAMLException } from 'js-yaml'
import { useContext, useEffect, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { isRecord } from './reviewModel'
import { SchemaRootContext } from './schemaRoot'

/** What a YAML editor holds: a map (`key: value` lines) or a list (`- item` lines). */
export type YamlKind = 'list' | 'map'

/** A value as YAML text; nothing is no text. */
export const toYaml = (value: unknown): string =>
  (value === undefined || value === null ? '' : dump(value, { lineWidth: -1, noRefs: true }))

/** The result of reading YAML text: the value (undefined for empty text), or what is wrong with it. */
export type YamlReading = { problem: string } | { value: unknown }

/**
 * YAML text as the value it stands for. Text that is not YAML says which line and why; YAML of
 * the wrong shape (a map was asked for and a list was written) says what shape is wanted.
 */
export const fromYaml = (text: string, kind: YamlKind): YamlReading => {
  if (text.trim() === '') { return { value: undefined } }
  try {
    const parsed: unknown = load(text)
    if (parsed === undefined || parsed === null) { return { value: undefined } }
    const fits = kind === 'map' ? isRecord(parsed) : Array.isArray(parsed)
    return fits ? { value: parsed } : { problem: t(kind === 'map' ? 'app.widgets.form.yaml-not-map' : 'app.widgets.form.yaml-not-list') }
  } catch (error) {
    if (error instanceof YAMLException) {
      const line = error.mark ? error.mark.line + 1 : undefined
      return { problem: t(line === undefined ? 'app.widgets.form.yaml-invalid' : 'app.widgets.form.yaml-invalid-line', { line: line ?? 0, reason: error.reason }) }
    }
    throw error
  }
}

/** The key a field's YAML problem is held under: its absolute path in the form. */
const keyOf = (fieldPath: FieldPath): string => fieldPath.join('.')

/**
 * The field's rule for YAML: while the text typed does not parse, the field is in error and the submit
 * is refused. What the person sees is then not what the field holds, and a submit of the last valid
 * value would send something other than the text on screen. The error is the field's own — it counts
 * in the action bar and "Go to next" lands on it — and it clears when the YAML parses, or when the
 * person leaves YAML mode (which discards the edit).
 */
export const yamlRule = (problems: ReadonlyMap<string, string>, fieldPath: FieldPath): Rule => ({
  validator: () => {
    const problem = problems.get(keyOf(fieldPath))
    return problem ? Promise.reject(new Error(problem)) : Promise.resolve()
  },
})

/**
 * Editor for a map or a list as YAML, the way Kubernetes is written. What is typed is read on every
 * change: valid YAML becomes the field's value. YAML that does not parse leaves the LAST VALID value in
 * the field, keeps the text as typed, and makes the field fail (`yamlRule`) with what is wrong and on
 * which line, drawn as the field's error under it. `onProblem` tells the owner there is one, so it can
 * offer to leave YAML mode, discarding the edit.
 */
export const YamlValueInput = ({ fieldPath, id, kind, onChange, onProblem, value }: {
  fieldPath: FieldPath
  id?: string
  kind: YamlKind
  onChange?: (next: unknown) => void
  onProblem?: (problem: string | undefined) => void
  value?: unknown
}): React.ReactNode => {
  useTranslation()
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  const form = AntdForm.useFormInstance()
  const root = useContext(SchemaRootContext)
  const [text, setText] = useState(() => toYaml(value))
  const [problem, setProblem] = useState<string | undefined>()
  const key = keyOf(fieldPath)

  const report = (message: string | undefined) => {
    if (message) {
      root?.yamlProblems.set(key, message)
    } else {
      root?.yamlProblems.delete(key)
    }
    setProblem(message)
    onProblem?.(message)
    form.validateFields([fieldPath]).catch(() => undefined)
  }
  // Leaving YAML mode drops the text: no problem is left behind to refuse a submit for it.
  useEffect(() => () => {
    if (root?.yamlProblems.delete(key)) { form.validateFields([fieldPath]).catch(() => undefined) }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on unmount
  }, [])

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = event.target.value
    setText(next)
    const reading = fromYaml(next, kind)
    if ('problem' in reading) {
      report(reading.problem)
      return
    }
    onChange?.(reading.value)
    report(undefined)
  }

  return (
    <Input.TextArea
      autoSize={{ maxRows: 16, minRows: 3 }}
      disabled={disabled}
      id={id}
      onChange={handleChange}
      spellCheck={false}
      status={problem ? 'error' : undefined}
      style={{ fontFamily: 'var(--font-mono, monospace)' }}
      value={text}
    />
  )
}
