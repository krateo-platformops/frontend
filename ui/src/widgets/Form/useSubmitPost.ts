import type { FormInstance } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useFragmentExtras } from '../../context/PageRootContext'
import { getLocale, t } from '../../i18n'
import { useWidgetTransport } from '../../transport/widgetTransport'
import type { PickState } from '../../utils/sourcePick'

import type { ServerFieldError } from './applyFieldErrors'
import type { FieldCheckEnv } from './fieldCheck'
import type { ResultSpec } from './FormResult'
import { firstMatch, type PostAnswer, pickBodyExtras, sendPost } from './postOutcome'
import { bodyFromPicks, bodyViewerLanguage, changedFieldNames, mapSubmitOutcome, resultForMissingExtras, type ShownAlert, type SubmitPostSpec } from './submitPost'

/**
 * A Form's `submitPost` and what its `fieldChecks` need: the allow-listed post of the transport in
 * scope (token-less on both, transport/allowlistedPost.ts), the page's fragment extras a CR may send
 * in a body, and what an answer put on screen — a Result instead of the form, an inline Alert above
 * the buttons. While a submit is in flight `posting` is true (the form disabled, the button loading)
 * and a second one is ignored; unmounting aborts it. `values` are JSON-ready (dates as ISO strings).
 * When the page lacks an extra the spec's `requiresExtras` names, that Result is the one on screen, from the
 * first render: nothing is posted, because the form behind it could only fail.
 */
export const useSubmitPost = (
  form: FormInstance,
  applyErrors: (errors: readonly ServerFieldError[]) => void,
  spec?: SubmitPostSpec,
  onAnswer?: (answer: PostAnswer) => void,
  /** what a `sourcePicks` pick chose (sent by `bodyFromPicks`), the source itself (`bodyViewerLanguage`), and a fresh read of it for an answer that says it has changed */
  source?: { data?: Record<string, unknown>; picks: Readonly<Record<string, PickState>>; reload?: () => Promise<unknown> },
) => {
  const { post } = useWidgetTransport()
  const extras = useFragmentExtras()
  const [result, setResult] = useState<ResultSpec | null>(null)
  const [alert, setAlert] = useState<ShownAlert | null>(null)
  const [posting, setPosting] = useState(false)
  const inFlight = useRef<AbortController | null>(null)
  useEffect(() => () => { inFlight.current?.abort() }, [])
  const checkEnv = useMemo<FieldCheckEnv>(() => ({ extras, onResult: setResult, post }), [extras, post])

  const submit = async (spec: SubmitPostSpec, values: Record<string, unknown>) => {
    if (inFlight.current) { return }
    const controller = new AbortController()
    inFlight.current = controller
    setPosting(true)
    setAlert(null)
    // The page's extras win over a field of the same name: they are what the link carried.
    const language = bodyViewerLanguage(spec.bodyViewerLanguage, source?.data, getLocale())
    const body = { ...values, ...bodyFromPicks(spec.bodyFromPicks, source?.picks ?? {}, values), ...language, ...pickBodyExtras(spec.bodyExtras, extras) }
    const outcome = await sendPost(post, spec.path, body, { signal: controller.signal, timeoutMs: spec.timeoutMs })
    // Unmounted meanwhile: nothing to show, and no one to show it to.
    if (outcome.kind === 'aborted') { return }
    // Nothing else sets it while this submit holds it (a second submit returns at the guard above),
    // so releasing it after the await cannot overwrite another submit's controller.
    // eslint-disable-next-line require-atomic-updates
    inFlight.current = null
    setPosting(false)
    if (outcome.kind === 'answer') { onAnswer?.(outcome) }
    // The service may have gone back to a version that does not know the language key: read again what it lists, so that the person's next press fits it.
    if (outcome.kind === 'answer' && outcome.status === 400 && Object.keys(language).length > 0) { void source?.reload?.() }
    // What the form showed has changed (a text the source updated meanwhile): clear exactly the named fields, keep every other value,
    // read the source again so the new text and its version are drawn, and say so once. No other effect of the same entry applies.
    const changed = outcome.kind === 'answer' ? firstMatch(spec.responses, outcome)?.changedSource : undefined
    if (outcome.kind === 'answer' && changed) {
      const registered = new Set(form.getFieldsError().map(({ name }) => name.join('.')))
      const named = changedFieldNames(changed, outcome.body).filter((name) => registered.has(name))
      for (const name of named) {
        const path = name.split('.')
        form.setFieldValue(path, typeof form.getFieldValue(path) === 'boolean' ? false : undefined)
      }
      // A WARNING under each cleared field, not an error: the box is not wrong, it is waiting for a new yes. It is drawn inside the yellow mark
      // of the field (Form.module.css `sourceCheckbox`), and the next tick (or the next send, with its own required error) replaces it.
      form.setFields(named.map((name) => ({ errors: [], name: name.split('.'), warnings: [changed.fieldMessage ?? t('app.widgets.form.field-message-default')] })))
      const said = changed.alert ? mapSubmitOutcome({ path: spec.path, responses: [{ alert: changed.alert }] }, outcome) : undefined
      if (said?.kind === 'alert') { setAlert(said.alert) }
      void source?.reload?.()
      return
    }
    const effect = mapSubmitOutcome(spec, outcome)
    if (effect.kind === 'result') { setResult(effect.result) }
    if (effect.kind === 'alert') { setAlert(effect.alert) }
    if (effect.kind === 'fieldErrors') {
      // Only the fields this form has; a response naming none of them is told as an Alert.
      const registered = new Set(form.getFieldsError().map(({ name }) => name.join('.')))
      const known = effect.errors.filter(({ name }) => registered.has(name))
      if (known.length) {
        applyErrors(known.map(({ message, name }) => ({ message, path: name.split('.') })))
      } else {
        setAlert(effect.fallback)
      }
    }
  }

  const missingResult = resultForMissingExtras(spec, extras)

  /**
   * The form back. With the values it holds (the form's own store keeps them while a result stands in for it), or, when the action says `clear`, at its
   * initial values: what was typed and every tick go, because they belong to the answer just given.
   */
  const reopen = (clear = false) => {
    setResult(null)
    setAlert(null)
    if (clear) { form.resetFields() }
  }

  return { alert, checkEnv, lacksExtras: missingResult !== undefined, posting, reopen, result: missingResult ?? result, submit }
}
