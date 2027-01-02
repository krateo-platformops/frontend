/** Most values a widget may hand the one it opens, and the longest of them (the same bounds a write's `setExtras` keeps). */
const MAX_EXTRAS_VALUES = 16
const MAX_EXTRAS_VALUE_LENGTH = 512

/**
 * The extras whose values the SERVER wrote (`extrasValues` of an action, `extras` of a Flex item): taken as the text they are, no row involved, so a Button or a
 * Card can open a form for the object it shows. A value that is not a non-empty string is left out; at most 16 are kept,
 * each cut at 512 characters. Undefined when none is left, so the widget is read exactly as without them.
 */
export const writtenExtras = (values: Readonly<Record<string, unknown>> | undefined): Record<string, string> | undefined => {
  if (!values) { return undefined }
  const kept = Object.entries(values)
    .flatMap(([key, value]) => (typeof value === 'string' && value !== '' ? [[key, value.slice(0, MAX_EXTRAS_VALUE_LENGTH)] as const] : []))
    .slice(0, MAX_EXTRAS_VALUES)
  return kept.length > 0 ? Object.fromEntries(kept) : undefined
}
