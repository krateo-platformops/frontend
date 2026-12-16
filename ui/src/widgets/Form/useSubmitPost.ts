import type { FormInstance } from 'antd'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useFragmentExtras } from '../../context/PageRootContext'
import { useWidgetTransport } from '../../transport/widgetTransport'

import type { ServerFieldError } from './applyFieldErrors'
import type { FieldCheckEnv } from './fieldCheck'
import type { ResultSpec } from './FormResult'
import { type PostAnswer, pickBodyExtras, sendPost } from './postOutcome'
import { mapSubmitOutcome, resultForMissingExtras, type ShownAlert, type SubmitPostSpec } from './submitPost'

/**
 * A Form's `submitPost` and what its `fieldChecks` need: the allow-listed post of the transport in
 * scope (token-less on both, transport/allowlistedPost.ts), the page's fragment extras a CR may send
 * in a body, and what an answer put on screen — a Result instead of the form, an inline Alert above
 * the buttons. While a submit is in flight `posting` is true (the form disabled, the button loading)
 * and a second one is ignored; unmounting aborts it. `values` are JSON-ready (dates as ISO strings).
 * When the page lacks an extra the spec's `requiresExtras` names, that Result is the one on screen, from the
 * first render: nothing is posted, because the form behind it could only fail.
 */
export const useSubmitPost = (form: FormInstance, applyErrors: (errors: readonly ServerFieldError[]) => void, spec?: SubmitPostSpec, onAnswer?: (answer: PostAnswer) => void) => {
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
    const body = { ...values, ...pickBodyExtras(spec.bodyExtras, extras) }
    const outcome = await sendPost(post, spec.path, body, { signal: controller.signal, timeoutMs: spec.timeoutMs })
    // Unmounted meanwhile: nothing to show, and no one to show it to.
    if (outcome.kind === 'aborted') { return }
    // Nothing else sets it while this submit holds it (a second submit returns at the guard above),
    // so releasing it after the await cannot overwrite another submit's controller.
    // eslint-disable-next-line require-atomic-updates
    inFlight.current = null
    setPosting(false)
    if (outcome.kind === 'answer') { onAnswer?.(outcome) }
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

  /** The form back, with the values it holds (the form's own store keeps them while a result stands in for it). */
  const reopen = () => {
    setResult(null)
    setAlert(null)
  }

  return { alert, checkEnv, posting, reopen, result: missingResult ?? result, submit }
}
