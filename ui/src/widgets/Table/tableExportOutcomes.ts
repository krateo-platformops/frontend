/**
 * What snowplow says about the stages behind an export (snowplow 1.12.98: `X-Snowplow-Stage-Outcomes`, the stages of the export's
 * re-dispatched pages that did not succeed, as `/call` reports them: go/snowplow/howto/export.md and
 * go/snowplow/docs/howto-frontend-widget-stage-outcomes.md §2-3). The export answers 200 even when a step that reads rows failed or ran
 * out of time, so the body alone cannot tell a complete file from one holding only the header row.
 *
 * THREE ANSWERS, because nobody outside can tell which step the rows need (a side step, such as the last sign-in read from ClickHouse, can
 * fail while the rows are complete), so a failed step asks and does not refuse:
 *   - `failed`: some stage was cut or failed. The person is asked before anything is saved;
 *   - `denied`: the only stages left out are ones the person may not read. The file is saved with a note;
 *   - `complete`: header absent (an older snowplow, or a POST that reports none), `[]`, or only stages that are by design or not installed.
 */
export const STAGE_OUTCOMES_HEADER = 'x-snowplow-stage-outcomes'

export type Completeness = 'complete' | 'denied' | 'failed'

/** The reasons of a requester's own denial: the file is complete for what they may read. */
const DENIED = new Set(['Forbidden', 'NotFoundForRequester'])
/** Reasons that say nothing was cut: a write the export does not send, a dry run, a type that is not installed.
 * 'NotInstalled' is recorded only when snowplow KNOWS the type is not served on this cluster (its CRD and APIService
 * watches say so: go/snowplow/internal/resolvers/restactions/api/not_installed.go:113 at snowplow 1.12.98, set by
 * answerNotInstalled). When it does not know, or the API could not be reached, the request is sent and the failure
 * stays 'Error', 'Timeout' or 'NotFound' (not_installed.go header: "UNKNOWN IS AS BEFORE"), which asks like any failed step.
 * stage_outcomes.go:103-107 defines it, stage_outcomes.go:180 groups it with the denials ("nothing was cut: no notice"). */
const QUIET = new Set(['NotInstalled', 'StageNotExecuted', 'WriteRefused'])

/**
 * The completeness a header value stands for. A value that is not the array snowplow documents, a truncated summary
 * (`{"truncated":true,"failed":N}`) and a reason this code does not know are all `failed`: the documented rule for a code from a newer snowplow.
 */
export const completenessOf = (header: string | null): Completeness => {
  if (header === null || header.trim() === '') { return 'complete' }
  let parsed: unknown
  try {
    parsed = JSON.parse(header)
  } catch {
    return 'failed'
  }
  if (!Array.isArray(parsed)) { return 'failed' }
  let completeness: Completeness = 'complete'
  for (const row of parsed) {
    const reason = typeof row === 'object' && row !== null ? (row as { reason?: unknown }).reason : undefined
    if (typeof reason !== 'string') { return 'failed' }
    if (QUIET.has(reason)) { continue }
    if (!DENIED.has(reason)) { return 'failed' }
    completeness = 'denied'
  }
  return completeness
}
