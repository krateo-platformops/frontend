/**
 * Picking one entry of a public source's list by the viewer's language (a Form's `sourcePicks`).
 *
 * Pure: it takes the JSON the page read, the pick's spec and the viewer's language, and answers what
 * the pick came to. Nothing is guessed: an entry is chosen only by its own language tag, never "the
 * first one".
 *
 * A pick belongs to a BLOCK of the source (`block`, a dotted path to an object). While the source has no
 * such block the feature is `inactive`, and everything that depends on a pick behaves as if there were
 * none (a source that does not know the feature changes nothing). Inside an active block the list at
 * `from` (relative to the block) is either missing (`absent`: this thing is not offered), or has an entry
 * for the viewer's language, else for the block's fallback language (`picked`), else for neither
 * (`unresolved`). `unavailable` is not decided here: it is the state of every pick while the source itself gave nothing
 * (its read failed), which the caller knows and this function, given only the JSON, cannot.
 */
import { readField } from './publicSource'

export interface PickSpec {
  /** the name the Form's fields and body refer to */
  name: string
  /** dotted path of the object in the source that carries the feature; its absence turns the pick off */
  block: string
  /** dotted path, inside the block, of the list of entries, one per language */
  from: string
  /** dotted path, inside the block, of the language tag to use when the viewer's language has no entry */
  fallbackLanguage?: string
  /** the entry's field holding its language tag (default `language`) */
  languageField?: string
}

/** The scalar fields of the chosen entry. */
export type PickedEntry = Record<string, string | number | boolean>

export type PickState =
  | { state: 'inactive' }
  | { state: 'absent' }
  | { state: 'unavailable' }
  | { state: 'unresolved' }
  | { entry: PickedEntry; language: string; state: 'picked'; usedFallback: boolean }

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const normal = (tag: string): string => tag.trim().toLowerCase().replace(/_/g, '-')
const base = (tag: string): string => normal(tag).split('-')[0]

/** The entry for a language tag: the same tag first, then the same primary language (`it` and `it-IT` meet). */
const entryFor = (entries: Array<Record<string, unknown>>, field: string, wanted: string): Record<string, unknown> | undefined => {
  const tagOf = (entry: Record<string, unknown>): string | undefined => (typeof entry[field] === 'string' ? normal(entry[field]) : undefined)
  return entries.find((entry) => tagOf(entry) === normal(wanted))
    ?? entries.find((entry) => { const tag = tagOf(entry); return tag !== undefined && base(tag) === base(wanted) })
}

/** The tag of a plain list that fits a language, as the list spells it: the same tag, else the same primary language. Undefined when `list` is not a list or none fits. */
export const listedLanguage = (list: unknown, wanted: string): string | undefined => {
  if (!Array.isArray(list)) { return undefined }
  const tags = list.filter((tag): tag is string => typeof tag === 'string' && tag.trim() !== '')
  return tags.find((tag) => normal(tag) === normal(wanted)) ?? tags.find((tag) => base(tag) === base(wanted))
}

const scalars = (entry: Record<string, unknown>): PickedEntry => Object.fromEntries(
  Object.entries(entry).filter((pair): pair is [string, string | number | boolean] => ['string', 'number', 'boolean'].includes(typeof pair[1])),
)

export const resolvePick = (spec: PickSpec, source: Record<string, unknown> | undefined, viewerLanguage: string): PickState => {
  const block = readField(source, spec.block)
  if (!isPlainObject(block)) { return { state: 'inactive' } }
  const list = readField(block, spec.from)
  if (!Array.isArray(list)) { return { state: 'absent' } }
  const entries = list.filter(isPlainObject)
  const field = spec.languageField ?? 'language'
  const own = entryFor(entries, field, viewerLanguage)
  if (own) { return { entry: scalars(own), language: String(own[field]), state: 'picked', usedFallback: false } }
  const fallbackTag = spec.fallbackLanguage ? readField(block, spec.fallbackLanguage) : undefined
  const fallback = typeof fallbackTag === 'string' ? entryFor(entries, field, fallbackTag) : undefined
  if (fallback) { return { entry: scalars(fallback), language: String(fallback[field]), state: 'picked', usedFallback: true } }
  return { state: 'unresolved' }
}

/** A text is SHORT when it has no line break and at most this many characters; anything else is LONG. */
export const SHORT_TEXT_LIMIT = 300

/**
 * Short: one sentence that a screen reader says as the checkbox's own name, so what is ticked is exactly the text
 * that is stored with its version. Long: a region that is read first, with a neutral sentence beside the tick.
 */
export const isShortText = (text: string): boolean => text.length <= SHORT_TEXT_LIMIT && !/[\r\n]/.test(text)

/** The paragraphs of a long text: an empty line starts a new one, a single line break stays a line break; nothing else is changed. */
export const paragraphsOf = (text: string): string[] => text.replace(/\r\n?/g, '\n').split(/\n{2,}/)
