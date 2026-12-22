/**
 * What a `service` action puts in its address: the path and the query, filled from the row, the form or the page, and
 * where a refusal's causes link to.
 *
 * Every value is encoded as ONE piece. A path placeholder never adds a segment, a `/`, a `?` or a `..`; a query value
 * never adds a parameter. A value that is not plain (missing, empty, a list, an object) makes the whole address
 * unbuildable: a change is never sent to a half-built address.
 */
import { isPathOfThisApp } from '../transport/sameOriginPath'

import { fillRowText } from './confirmationRow'

const PLACEHOLDER = /\$\{([^}]+)\}/g

/** The values placeholders read: the page's parameters, then the row or the form (which wins on a shared name). */
export const placeholderSource = (pageParams: Readonly<Record<string, string>> | undefined, row: unknown): Record<string, unknown> =>
  ({ ...pageParams, ...(typeof row === 'object' && row !== null ? row : {}) })

/** One placeholder's plain value, or null. */
const plainValue = (name: string, source: Record<string, unknown>): string | null => {
  const { missing, text } = fillRowText(`\${${name.trim()}}`, source, true)

  return missing || text.trim() === '' ? null : text
}

/**
 * `template` with each `${name}` replaced by its value, encoded as one path segment, or null when one cannot be
 * filled. A value that would be a `.` or `..` segment is refused: it would climb out of where the path is meant to be.
 */
export const fillPath = (template: string, source: Record<string, unknown>): string | null => {
  let ok = true
  const filled = template.replace(PLACEHOLDER, (_, name: string) => {
    const value = plainValue(name, source)
    if (value === null || value === '.' || value === '..') {
      ok = false

      return ''
    }

    return encodeURIComponent(value)
  })

  return ok ? filled : null
}

/** The query as name -> value text, each value filled (and left unencoded: the call encodes each as one value), or null. */
export const fillQuery = (query: Readonly<Record<string, string>> | undefined, source: Record<string, unknown>): Record<string, string> | null | undefined => {
  if (!query) { return undefined }
  const out: Record<string, string> = {}
  for (const [name, template] of Object.entries(query)) {
    let ok = true
    out[name] = template.replace(PLACEHOLDER, (_, key: string) => {
      const value = plainValue(key, source)
      if (value === null) { ok = false }

      return value ?? ''
    })
    if (!ok) { return null }
  }

  return out
}

/** A refusal's cause, as a Kubernetes Status carries it. */
export interface ServiceCause {
  field: string
  message: string
  reason: string
}

/** The causes a refusal names, read defensively: anything that is not text is dropped. */
export const causesOfRefusal = (body: unknown): ServiceCause[] => {
  const causes = (body as { details?: { causes?: unknown } } | null)?.details?.causes
  if (!Array.isArray(causes)) { return [] }

  return causes.flatMap((cause: unknown) => {
    if (typeof cause !== 'object' || cause === null) { return [] }
    const { field, message, reason } = cause as Record<string, unknown>
    if (typeof reason !== 'string' || reason === '') { return [] }

    return [{ field: typeof field === 'string' ? field : '', message: typeof message === 'string' ? message : '', reason }]
  })
}

/** One entry of `causeLinks`. */
export interface CauseLink {
  parts?: readonly string[]
  path: string
  reason: string
  split?: string
}

/**
 * The portal path a cause links to, or null when it is shown as text: no entry for its `reason`; a `field` that does not
 * cut into exactly the entry's `parts`; a piece that is empty; or a result that is not a path of this portal. The author
 * says per reason whether and how `field` is split; the text of the cause is never guessed from.
 */
export const causeLinkPath = (cause: ServiceCause, links: readonly CauseLink[] | undefined): string | null => {
  const link = links?.find((entry) => entry.reason === cause.reason)
  if (!link) { return null }
  let pieces: Record<string, string>
  if (link.split === undefined || link.split === '') {
    pieces = { field: cause.field }
  } else {
    const cut = cause.field.split(link.split)
    const names = link.parts ?? []
    if (names.length === 0 || cut.length !== names.length) { return null }
    pieces = Object.fromEntries(names.map((name, index) => [name, cut[index]]))
  }
  let ok = true
  const path = link.path.replace(PLACEHOLDER, (_, name: string) => {
    const value = pieces[name.trim()]
    if (value === undefined || value === '' || value === '.' || value === '..') {
      ok = false

      return ''
    }

    return encodeURIComponent(value)
  })

  return ok && isPathOfThisApp(path) ? path : null
}
