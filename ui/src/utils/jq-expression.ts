import { useConfigContext } from '../context/ConfigContext'
import { anonymousFetch } from '../public/anonymousTransport'
import { type TransportFetch, useWidgetTransport } from '../transport/widgetTransport'

import { SessionEndedError } from './sessionEndedError'

/**
 * A `${ … }` wrapper that is not a wrapper at all. Thrown rather than returned, because the value
 * this function used to return in its place was THE EXPRESSION'S OWN SOURCE TEXT — which a caller
 * then wrote into a request body. `useHandleActions` catches it and shows the person a notification;
 * nothing is dispatched, because the throw happens while the payload is still being built.
 */
export class JqExpressionError extends Error {
  constructor(expression: string) {
    super(`Not a \${…} expression: ${JSON.stringify(expression.length > 120 ? `${expression.slice(0, 120)}…` : expression)}`)
    this.name = 'JqExpressionError'
  }
}

/**
 * `/jq` did not give an answer: the request failed (a network error, a non-2xx status) or its body could not be read.
 * Thrown, never turned into a value. The old return of '' here let a write go out with an empty name or empty labels
 * where the expression's result belonged; a REAL '' or null that jq evaluated to is a valid value and is still returned.
 * `useHandleActions` stops an action that is still building its body on this, before anything is confirmed or sent.
 */
export class JqEvaluationError extends Error {
  constructor(readonly expression: string, cause: unknown) {
    super(`The expression could not be evaluated: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'JqEvaluationError'
    this.cause = cause
  }
}

/**
 * Resolves a single jq expression wrapped in ${} against `values`, via snowplow's `/jq` endpoint.
 * Everything in `values` is sent to the server — the caller decides what that is (a form's secret
 * fields never are; see utils/secretJq.ts).
 *
 * `read` is the widget transport's `fetch` (transport/widgetTransport.ts), which owns the credential: the
 * signed-in one adds the bearer, the anonymous one sends none. Defaults to anonymous, so a caller
 * that passes nothing sends no credential rather than a stored one.
 * Example: '${"repo name: " + .json.spec.git.toRepo.name + ", event reason: " + .event.reason + ", response kind: " + .response.kind}'
 */
export const resolveJqExpression = async (url: string, expression: string, values: Record<string, unknown>, read: TransportFetch = anonymousFetch): Promise<unknown> => {
  // TRIMMED, matching secretJq's `expressionBody`. The two checks disagreed, and this was the
  // untrimmed one: a chart writing `value: >` gets a folded block with a TRAILING NEWLINE, so a
  // perfectly good `${ … }` arrives as "${ … }\n", fails `endsWith('}')`, and used to be returned
  // verbatim with only a console.warn — poisoning the payload with jq source and failing at
  // admission with "expected map, got ${ .json as $f…" (portal#226). `>-` in the chart avoids it;
  // tolerating the whitespace here means a chart author cannot cause it at all.
  const trimmed = expression.trim()
  if (!trimmed.startsWith('${') || !trimmed.endsWith('}')) {
    throw new JqExpressionError(expression)
  }

  // Remove ${ and }
  const jqExpression = trimmed.slice(2, -1)

  let res: Awaited<ReturnType<TransportFetch>>
  try {
    res = await read(url, {
      body: JSON.stringify({ data: values, query: jqExpression }),
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
    })
  } catch (error) {
    throw new JqEvaluationError(jqExpression, error)
  }
  if (res.status === 401) {
    throw new JqEvaluationError(jqExpression, new SessionEndedError(await res.json().catch(() => null)))
  }
  if (!res.ok) {
    throw new JqEvaluationError(jqExpression, new Error(`API request failed: ${res.status} ${res.statusText}`))
  }
  // `unknown`, not `string`: /jq returns whatever the expression evaluated to, and a whole-object
  // result is a FEATURE several charts depend on (a `payloadToOverride` with `name: spec` sets a
  // map). This used to be cast `as string` while returning objects at runtime — a type that lied
  // about a shipped behaviour.
  try {
    return await res.json()
  } catch (error) {
    throw new JqEvaluationError(jqExpression, error)
  }
}

/**
 * A DISPLAY template must yield text. `resolveJqExpression` returns whatever the expression
 * evaluated to, so the toast/notification/navigate paths narrow here rather than at eight call
 * sites — and a non-string is JSON-stringified rather than passed through `String()`, which would
 * render an object as "[object Object]" in front of a person.
 *
 * Payload overrides deliberately do NOT go through this: there a map is the point.
 */
export const jqText = (resolved: unknown): string => {
  if (typeof resolved === 'string') { return resolved }
  if (resolved === null || resolved === undefined) { return '' }
  if (typeof resolved === 'number' || typeof resolved === 'boolean' || typeof resolved === 'bigint') { return String(resolved) }
  return JSON.stringify(resolved) ?? ''
}

/**
 * A DISPLAY text from a template (a toast, a loading message): what the expression says, or `fallback` when `/jq` gave
 * no answer. These texts only describe what happened; the write they describe may already have been made, so a failed
 * render must never turn it into an error. A `fallback` of undefined leaves the caller's own default.
 */
export const displayText = async <T extends string | undefined>(render: () => Promise<unknown>, fallback: T): Promise<string | T> => {
  try {
    return jqText(await render())
  } catch (error) {
    if (error instanceof JqEvaluationError) { return fallback }
    throw error
  }
}

export function useResolveJqExpression() {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const url = `${config!.api.SNOWPLOW_API_BASE_URL}/jq`

  return (expression: string, values: Record<string, unknown>) => resolveJqExpression(url, expression, values, transport.fetch)
}
