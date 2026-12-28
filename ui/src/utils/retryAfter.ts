/**
 * Retry-After as whole seconds. Only the delay-seconds form, and only above zero: an HTTP-date, a
 * fraction, zero or garbage is "no Retry-After", and the message without a wait is shown.
 */
export const parseRetryAfter = (header: string | null | undefined): number | undefined => {
  const text = header?.trim()
  if (!text || !/^\d+$/.test(text)) { return undefined }
  const seconds = Number(text)
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined
}
