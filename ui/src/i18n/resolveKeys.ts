import { resolveMessage } from './resolve'
import { TRANSLATABLE_FIELD_NAMES } from './translatableFields.generated'

/**
 * THE SIBLING-KEY RULE, applied to a whole tree.
 *
 * Shape A of issue #317: a translatable field `foo` may have an optional sibling `fooKey` naming a
 * catalog key, and the literal `foo` stays as the fallback. For every object at any depth (arrays and
 * nested objects included) that carries `fooKey` as a string:
 *
 *   - `foo` is replaced by the resolved text, and
 *   - `fooKey` is REMOVED, so a widget never sees a field it did not declare.
 *
 * It is generic on purpose. 148 fields across 37 widget kinds are translatable, and a per-widget
 * resolver would be 37 places that can each forget one. The rule needs no schema at runtime: the
 * schemas (and so the CRDs) declare each `fooKey` beside the field it names, generated from one
 * annotation (`x-krateo-translatable`, see scripts/i18n-schema.ts).
 *
 * IT RETURNS THE SAME REFERENCE when nothing resolved. A widget with no `*Key` is therefore handed
 * the exact object it always was: no new identity for a memo or an effect to react to, which is what
 * "renders exactly as before" means for a tree that has not adopted keys.
 *
 * A name that merely ends in `Key` is NOT a message key. `valueKey` is a Table column's data path,
 * `bodyKey` a form field's request-body name, `parentKey` and `selectedKey` a Tree's: all real fields of
 * existing widgets, and `titleKey` looks exactly like them. What tells them apart is the stem: `<x>Key`
 * is a message key only when `<x>` is the name of a field some schema marks translatable
 * (TRANSLATABLE_FIELD_NAMES, generated from the `x-krateo-translatable` marks). `value`, `body` and
 * `parent` are not, so those fields are left alone, and a schema check refuses a node where a
 * `<x>Key` that is not generated sits beside a non-translatable `<x>`.
 */
const SUFFIX = 'Key'

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const DEFAULT_NAMES: ReadonlySet<string> = new Set(TRANSLATABLE_FIELD_NAMES)

export const resolveMessageKeys = <T>(tree: T, source?: string, translatable: ReadonlySet<string> = DEFAULT_NAMES): T => {
  const isMessageKeyField = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    if (!name.endsWith(SUFFIX) || name.length === SUFFIX.length) { return false }
    if (typeof value !== 'string' || value === '') { return false }
    const stem = name.slice(0, -SUFFIX.length)
    if (!translatable.has(stem)) { return false }
    const literal = owner[stem]
    return literal === undefined || typeof literal === 'string'
  }

  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      let changed = false
      const next = node.map((item) => {
        const resolved = walk(item)
        if (resolved !== item) { changed = true }
        return resolved
      })
      return changed ? next : node
    }
    if (!isPlainObject(node)) { return node }

    // The fields that have a key, found first so the literal is not copied over its own resolution
    // when it happens to come after `fooKey` in the object.
    const keyed = new Map<string, string>()
    for (const [name, value] of Object.entries(node)) {
      if (isMessageKeyField(name, value, node)) { keyed.set(name.slice(0, -SUFFIX.length), value as string) }
    }

    let changed = keyed.size > 0
    const next: Record<string, unknown> = {}
    for (const [name, value] of Object.entries(node)) {
      if (isMessageKeyField(name, value, node)) { continue }
      if (keyed.has(name)) {
        next[name] = resolveMessage(keyed.get(name)!, { literal: value, source })
        continue
      }
      const resolved = walk(value)
      if (resolved !== value) { changed = true }
      next[name] = resolved
    }
    // `fooKey` with no literal `foo` at all: the resolved text still has to land somewhere.
    for (const [field, key] of keyed) {
      if (!(field in next)) { next[field] = resolveMessage(key, { literal: undefined, source }) }
    }
    return changed ? next : node
  }
  return walk(tree) as T
}
