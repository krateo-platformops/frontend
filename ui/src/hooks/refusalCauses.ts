/**
 * The field causes of a refused write. snowplow forwards the apiserver's Status on a /call error,
 * and its `details` carries only `causes[]` (Kubernetes' documented cause types) and
 * `retryAfterSeconds`; `details` is absent when nothing survives, so an older snowplow yields none.
 */
export interface RefusalCause {
  /** The apiserver's dotted path (`spec.ports[0].port`); empty when the cause names no field. */
  field: string
  message: string
  reason: string
}

/** The usable causes of a Status body: a cause with no message says nothing to show. */
export const causesOf = (body: unknown): RefusalCause[] => {
  const details = (body as { details?: unknown } | null)?.details
  const causes = (details as { causes?: unknown } | null | undefined)?.causes
  if (!Array.isArray(causes)) { return [] }
  return causes.flatMap((entry: unknown) => {
    const cause = entry as { field?: unknown; message?: unknown; reason?: unknown } | null
    if (!cause || typeof cause !== 'object' || typeof cause.message !== 'string' || !cause.message.trim()) { return [] }
    return [{
      field: typeof cause.field === 'string' ? cause.field : '',
      message: cause.message,
      reason: typeof cause.reason === 'string' ? cause.reason : '',
    }]
  })
}

/**
 * Hands a refused write to the form that sent it. True only for a 422 with usable causes that the
 * form took over; everything else (another status, no causes, no form) is false and the caller
 * reports the refusal as it always has. `scrub` removes secret values from what the form is shown.
 */
export const handedToForm = (
  status: number,
  body: unknown,
  onRefused: ((causes: RefusalCause[], message?: string) => boolean) | undefined,
  scrub: (text: string) => string,
): boolean => {
  const causes = status === 422 ? causesOf(body) : []
  // The Status's own sentence rides along (scrubbed like the causes) so the form can say it as the primary line.
  const said = (body as { message?: unknown } | null)?.message
  const message = typeof said === 'string' && said.trim() ? scrub(said) : undefined
  const refused = causes.map((cause) => ({ ...cause, message: scrub(cause.message) }))
  return causes.length > 0 && !!(message === undefined ? onRefused?.(refused) : onRefused?.(refused, message))
}
