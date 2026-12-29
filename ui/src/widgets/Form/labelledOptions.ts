import type { JSONSchema4 } from 'json-schema'

import { getLocale } from '../../i18n/locale'

import type { OptionRegistry } from './fieldOptions'

/**
 * LABELLED OPTIONS: a string field whose `oneOf` lists `{const, title}` items is a closed choice
 * shown by its titles and stored by its consts — country names on screen, ISO-2 codes submitted:
 *
 * ```json
 * { "type": "string", "enum": ["low", "high"],
 *   "oneOf": [{ "const": "low", "title": "Low" }, { "const": "high", "title": "High" }] }
 * ```
 *
 * A chart keeps `enum` beside it so a frontend that predates labelled options still draws a Select
 * (of the raw values). When both are present `oneOf` supplies the labels, and the two lists must
 * name the same values: when they do not, the Form renders its error state naming the field and
 * both lists (labelledOptionsProblem), rather than silently trusting one of them.
 *
 * Only a `oneOf` whose every item has a string `const` is this (or an `enum` of codes on a field with
 * `format: "iso3166-alpha2"`, below); any other `oneOf` (a union of
 * object shapes, say) is left as it always was.
 */
export interface LabelledOption {
  label: string
  value: string
  description?: string
  /** The heading it is listed under in the open list (the Select's groups); options with no group stay above the groups, in their order. */
  group?: string
  /** The option is listed but cannot be chosen; `reason` says why. */
  disabled?: boolean
  reason?: string
  warning?: string
}

/** The `format` a string field declares to say its values are ISO 3166-1 alpha-2 country codes. */
export const COUNTRY_CODE_FORMAT = 'iso3166-alpha2'

const regionNames = new Map<string, Intl.DisplayNames | null>()

/** The country's name in `locale`, or undefined when the browser has none (or the code is not a region code). */
const regionName = (locale: string, code: string): string | undefined => {
  if (!regionNames.has(locale)) {
    try {
      regionNames.set(locale, new Intl.DisplayNames([locale], { fallback: 'none', type: 'region' }))
    } catch {
      regionNames.set(locale, null)
    }
  }
  try {
    const names = regionNames.get(locale)
    const name = names?.of(code)
    // `ZZ` is "Unknown Region": a well-formed code the browser has no country for answers with that, not with nothing.
    return name && name !== code && name !== names?.of('ZZ') ? name : undefined
  } catch { return undefined }
}

const localized = new WeakMap<object, { locale: string; options: LabelledOption[] }>()

/**
 * A field that declares `format: "iso3166-alpha2"` holds country codes: it is shown by the names the
 * BROWSER gives them in the active locale (Intl.DisplayNames, region), sorted by those names, and
 * still stores the code. The schema's own title (else the code) is what a name the browser lacks
 * falls back to. Opt-in only: nothing is inferred from the values.
 */
const countryOptions = (node: JSONSchema4, base: LabelledOption[]): LabelledOption[] => {
  const locale = getLocale()
  const cached = localized.get(node)
  if (cached?.locale === locale) { return cached.options }
  const collator = new Intl.Collator(locale)
  const options = base
    .map((option) => ({ ...option, label: regionName(locale, option.value) ?? option.label }))
    .sort((left, right) => collator.compare(left.label, right.label))
  localized.set(node, { locale, options })
  return options
}

const plainOptionsOf = (node: JSONSchema4): LabelledOption[] | undefined => {
  if (node.type !== 'string') { return undefined }
  if (!Array.isArray(node.oneOf) || node.oneOf.length === 0) {
    // A country field with only an `enum` of codes is a labelled choice too (the names come from the browser).
    return node.format === COUNTRY_CODE_FORMAT && Array.isArray(node.enum) && node.enum.length > 0 && node.enum.every((code) => typeof code === 'string')
      ? (node.enum).map((code) => ({ label: code, value: code }))
      : undefined
  }
  const items = node.oneOf as unknown[]
  if (!items.every((item) => !!item && typeof item === 'object' && typeof (item as { const?: unknown }).const === 'string')) { return undefined }
  return (items as Array<{ const: string; description?: unknown; disabled?: unknown; disabledReason?: unknown; group?: unknown; title?: unknown; warning?: unknown }>).map((item) => ({
    label: typeof item.title === 'string' && item.title ? item.title : item.const,
    value: item.const,
    ...(typeof item.group === 'string' && item.group.trim() ? { group: item.group.trim() } : {}),
    ...(typeof item.description === 'string' && item.description.trim() ? { description: item.description.trim() } : {}),
    ...(typeof item.warning === 'string' && item.warning.trim() ? { warning: item.warning.trim() } : {}),
    ...(item.disabled === true ? { disabled: true } : {}),
    ...(item.disabled === true && typeof item.disabledReason === 'string' && item.disabledReason.trim() ? { reason: item.disabledReason.trim() } : {}),
  }))
}

/** What an option list becomes for antd: with no `group` anywhere, the list itself; else the ungrouped options first, then one group per heading, in the order the headings first appear. */
export const groupedOptions = (options: LabelledOption[]): Array<LabelledOption | { label: string; options: LabelledOption[] }> => {
  if (!options.some((option) => option.group)) { return options }
  const headings = [...new Set(options.flatMap((option) => (option.group ? [option.group] : [])))]
  return [
    ...options.filter((option) => !option.group),
    ...headings.map((heading) => ({ label: heading, options: options.filter((option) => option.group === heading) })),
  ]
}

export const labelledOptionsOf = (node: JSONSchema4): LabelledOption[] | undefined => {
  const options = plainOptionsOf(node)
  return options && node.format === COUNTRY_CODE_FORMAT ? countryOptions(node, options) : options
}

/** The label a labelled-options field shows for a value, or undefined. */
export const optionLabelFor = (node: JSONSchema4 | undefined, value: unknown): string | undefined =>
  (node ? labelledOptionsOf(node)?.find((option) => option.value === value)?.label : undefined)

/**
 * Records the label of every labelled choice the schema declares, by field path. The registry only adds, so a choice that a later
 * schema no longer offers can still be named by what its field showed.
 */
export const recordSchemaLabels = (node: JSONSchema4 | undefined, registry: Pick<OptionRegistry, 'record'>, path: readonly string[] = []): void => {
  for (const [name, child] of Object.entries(node?.properties ?? {})) {
    const items = child.items && !Array.isArray(child.items) ? child.items : undefined
    const options = labelledOptionsOf(child) ?? (items ? labelledOptionsOf(items) : undefined)
    if (options) { registry.record([...path, name], options) }
    recordSchemaLabels(child, registry, [...path, name])
  }
}

const sameValues = (left: readonly unknown[], right: readonly unknown[]): boolean => {
  const leftSet = new Set(left.map(String))
  const rightSet = new Set(right.map(String))
  return leftSet.size === rightSet.size && [...leftSet].every((value) => rightSet.has(value))
}

const children = (node: JSONSchema4): Array<[string, JSONSchema4]> => {
  const own = Object.entries(node.properties ?? {})
  const items = node.items && !Array.isArray(node.items) ? children(node.items) : []
  return [...own, ...items]
}

/**
 * Why a schema's labelled options cannot be trusted, naming the first field whose `enum` and
 * `oneOf` consts differ; undefined when every such field agrees.
 */
export const labelledOptionsProblem = (schema: JSONSchema4 | undefined, prefix = ''): string | undefined => {
  if (!schema) { return undefined }
  for (const [key, node] of children(schema)) {
    const path = prefix ? `${prefix}.${key}` : key
    const options = labelledOptionsOf(node)
    if (options && Array.isArray(node.enum) && !sameValues(node.enum, options.map((option) => option.value))) {
      return `The field \`${path}\` lists different values in \`enum\` (${node.enum.map(String).join(', ')}) and in \`oneOf\` (${options.map((option) => option.value).join(', ')}). Make the two lists name the same values.`
    }
    const nested = labelledOptionsProblem(node, path)
    if (nested) { return nested }
  }
  return undefined
}
