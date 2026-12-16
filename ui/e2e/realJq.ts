import type { Route } from '@playwright/test'
import { first } from 'jq-wasm'

/**
 * A stand-in for snowplow's `/jq` endpoint that really EVALUATES the expression it is given (jq compiled to
 * WebAssembly), on the data it is given. A canned answer would pass whatever the page sent; this one answers
 * what the server would, and fails the way the server does (a 500 with the reason) when the expression cannot
 * be evaluated on that data.
 *
 * Use it from a `page.route` handler for the endpoint's path: `return answerJq(route)`.
 */
export const answerJq = async (route: Route): Promise<void> => {
  const { data, query } = route.request().postDataJSON() as { data: unknown; query: string }
  try {
    const result = await first(data as object, query)
    await route.fulfill({ body: JSON.stringify(result), contentType: 'application/json', status: 200 })
  } catch (error) {
    await route.fulfill({ body: JSON.stringify({ message: String((error as Error).message ?? error) }), contentType: 'application/json', status: 500 })
  }
}
