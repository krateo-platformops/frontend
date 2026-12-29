/**
 * Running a Table export and handing the browser the file (snowplow#980, 1.12.62).
 *
 * Separate from `tableExport.ts` on purpose: that module is pure and says WHAT to ask for, this one
 * performs the request. It follows the widget fetch's own conventions — same base URL, the widget
 * transport's credential (the bearer signed in, none on a public page), and a 401 raising the in-place session-resume modal rather than failing the
 * download, because an export is exactly the sort of thing a person starts after leaving a tab open.
 *
 * THE THREE FORMATS FAIL DIFFERENTLY at the 50,000-row bound, and that is the whole reason this is
 * not a two-line fetch:
 *   - csv and json are TRUNCATED: the first 50,000 rows come back with `X-Export-Truncated: true`,
 *     so the file is valid and the caller must say it is partial;
 *   - pdf is NOT truncated: hitting the bound answers 422 with a JSON body and NO FILE, so there is
 *     nothing to download and the caller must show the error instead.
 * Reporting either as a plain success would hand someone a silently incomplete export, which is the
 * failure this whole feature is meant to avoid.
 */
import { resolveMessage, t } from '../../i18n'
import { anonymousFetch } from '../../public/anonymousTransport'
import type { TransportFetch } from '../../transport/widgetTransport'

import { exportFileName } from './exportFileName'
import { EXPORT_REFUSED, type ExportFormat } from './tableExport'
import { type Completeness, completenessOf, STAGE_OUTCOMES_HEADER } from './tableExportOutcomes'

/** snowplow's marker that a csv/json export stopped at the row bound. */
export const TRUNCATED_HEADER = 'x-export-truncated'

export type ExportOutcome =
  /** A file was produced. `truncated` means it holds the first 50,000 rows and no more; `incomplete` says part of the data could not be read (`failed`: the person chose to save it anyway) or may not be read by this person (`denied`). */
  | { ok: true; truncated: boolean; incomplete?: 'denied' | 'failed' }
  /** The person was asked about an incomplete file and said no: nothing was saved and nothing more is to be said. */
  | { ok: false; cancelled: true; message: string }
  /** No file. `message` is snowplow's own, when it gave one. */
  | { ok: false; message: string }
  /** The token was refused; the session-resume modal has been raised and the caller shows nothing. */
  | { ok: false; sessionExpired: true; message: string }

export interface ExportTransport {
  /**
   * The widget transport's `read`, which owns the credential (transport/widgetTransport.ts): this
   * module never adds one. Defaults to anonymous, so a caller that passes none sends no credential.
   * Injected in tests too, so the outcome logic runs without a network or a DOM.
   */
  fetch?: TransportFetch
  /** Called on a 401, mirroring the widget query's own handling. */
  onSessionExpired?: () => void
  /**
   * Asked when snowplow says part of the data could not be read, before the file is saved; true saves the file that was already fetched
   * (no second request). Without it such a file is not saved. When snowplow later refuses such an export itself and takes a parameter
   * for "export anyway", this is where the second request goes: the rest of the flow does not change.
   */
  confirmIncomplete?: (failedStep: boolean) => Promise<boolean>
  /** The page knows the file will not hold everything (Table `exportIncompleteReason`): the person is asked even when snowplow reports no failed step. */
  knownIncomplete?: boolean
  /** Hands the file to the browser. Replaced in tests. */
  deliver?: (blob: Blob, filename: string) => void
}

/** The download the Markdown widget already performs, factored out so both read the same. */
const deliverDefault = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob)
  const file = document.createElement('a')
  file.href = url
  file.download = filename
  file.click()
  URL.revokeObjectURL(url)
}

/** snowplow's error message, when the body carries one. */
const messageOf = async (response: Response): Promise<string> => {
  try {
    const body: unknown = await response.clone().json()
    const message = (body as { message?: unknown })?.message
    if (typeof message === 'string' && message.length > 0) {
      return message
    }
  } catch {
    // A non-JSON body is normal for some failures; fall through to the status line.
  }
  return `${response.status} ${response.statusText}`.trim()
}

/** The widget's own reason, when the export path refused the file (EXPORT_PATH); any other message as it is. The reason ends snowplow's message, which quotes the path before it. */
const refusalOf = (message: string): string => {
  const at = message.lastIndexOf(EXPORT_REFUSED)
  const reason = at === -1 ? '' : message.slice(at + EXPORT_REFUSED.length).trim()
  // After the marker in the quoted path comes the end of a string, written " or, quoted once more, \".
  if (reason === '' || /^\\?"/.test(reason)) { return message }

  return reason.startsWith('app.') ? resolveMessage(reason, { source: 'table export' }) : reason
}

/**
 * Fetch an export and deliver it, returning what the caller must tell the person.
 *
 * `url` is the full snowplow `/export` URL — the widget's `/call` query with the export query
 * (`buildExportRequest`) after it — as `exportRequestFor` builds it (hooks/useWidgetQuery.ts).
 */
export const runExport = async (url: string, extras: string | null, format: ExportFormat, filename: string, transport: ExportTransport = {}): Promise<ExportOutcome> => {
  const doFetch = transport.fetch ?? anonymousFetch
  const deliver = transport.deliver ?? deliverDefault

  // POST, with `extras` in the body — snowplow's POST /export, the same envelope and decoder as
  // POST /call/read. Every other parameter stays on the query, which is why the URL arrives
  // already built. The body is what removes the URL-length ceiling a large filter would hit.
  //
  // `extras` reaches us as the JSON STRING the GET form would have URL-encoded, so it is parsed
  // back into the object the body envelope wants. A string that will not parse is a bug upstream
  // of here; it is reported rather than thrown, because an unparseable filter must not look like
  // a failed export.
  let body: string
  try {
    // `export: "true"` tells the widget's RESTAction that this read makes a file (`.export`), so one that draws only a window on screen can
    // answer with every row. It widens no access: snowplow runs the read as the viewer either way. A RESTAction that does not read it answers as before.
    // An `export` the widget already carries (a chart's, or one in the page's address) is kept: ours is only the value when none is set.
    body = JSON.stringify({ extras: { export: 'true', ...(extras === null ? {} : (JSON.parse(extras) as Record<string, unknown>)) } })
  } catch {
    return { message: t('app.widgets.table.export-filters-unencodable'), ok: false }
  }

  let response: Response
  try {
    response = await doFetch(url, {
      body,
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
  } catch (error) {
    return { message: (error as Error).message || t('app.widgets.table.export-not-requested'), ok: false }
  }

  if (response.status === 401) {
    transport.onSessionExpired?.()
    return { message: t('app.widgets.table.export-session-expired'), ok: false, sessionExpired: true }
  }
  // pdf at the row bound. Named explicitly because it is the ONE case where the request was
  // well-formed, the data was there, and there is still no file to hand over.
  if (response.status === 422 && format === 'pdf') {
    return { message: await messageOf(response), ok: false }
  }
  // 431 Request Header Fields Too Large: the gateway refused the URL, so the request never
  // reached snowplow and its body says nothing useful. Moving `extras` into the POST body removed
  // the big contributor, but the QUERY can still overflow on its own: `header` is sent once per
  // column, so a very wide table carries a long URL from its labels alone. Reporting that as a
  // generic failure would read as "the export is broken" rather than "this request is too long to
  // send", which points at nothing the person can act on.
  if (response.status === 431) {
    return { message: t('app.widgets.table.export-too-wide'), ok: false }
  }
  if (!response.ok) {
    return { message: refusalOf(await messageOf(response)), ok: false }
  }

  const truncated = response.headers.get(TRUNCATED_HEADER) === 'true'
  const blob = await response.blob()
  // A zero-byte 200 would otherwise download as an empty file and read as a successful export.
  if (blob.size === 0) {
    return { message: t('app.widgets.table.export-empty'), ok: false }
  }
  // snowplow answers 200 with the rows it could read when a step failed or ran out of time (tableExportOutcomes.ts). Any other 2xx is not the answer it gives.
  const completeness: Completeness = response.status === 200 ? completenessOf(response.headers.get(STAGE_OUTCOMES_HEADER)) : 'failed'
  // One question for both: a failed step, and what the page already knows is missing.
  if (completeness === 'failed' || transport.knownIncomplete) {
    if (!(await transport.confirmIncomplete?.(completeness === 'failed'))) { return { cancelled: true, message: '', ok: false } }
  }
  deliver(blob, exportFileName(response.headers.get('content-disposition'), filename))
  return completeness === 'complete' ? { ok: true, truncated } : { incomplete: completeness, ok: true, truncated }
}
