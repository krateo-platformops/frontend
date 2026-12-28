import type { JSONSchema4 } from 'json-schema'
import { isEqual } from 'lodash'

import { t } from '../../i18n'
import { maskSecretPaths, type SecretPath, secretFieldPaths } from '../../utils/secretFields'
import { describeDataAddress } from '../FileInput/dataAddress'

import { labelForPath } from './fieldLabels'
import type { FieldLabelRegistry } from './fieldLabels'
import { getFieldOptionsSpec, type OptionRegistry } from './fieldOptions'
import { goneText, isGone, schemaChoices } from './goneChoice'
import { labelledOptionsOf, optionLabelFor } from './labelledOptions'
import { formSections, GENERAL_SECTION, isGroup, LOCATION_SECTION, locationKeys, NAME_KEYS, NAMESPACE_KEYS, nameIn } from './sections'
import { getDefaultsFromSchema } from './utils'
import { hiddenPaths } from './visibleWhen'

/**
 * What the Review step shows, as data: the form's sections in the form's order, each a list of rows,
 * a nested object a sub-heading with its values indented under it (never a YAML block), every value
 * marked when it is the schema's default, and the optional fields nothing was entered in collapsed
 * into one line. A pure function of the schema and the values, so what is reviewed is testable
 * without rendering.
 */
export type ReviewRow =
  | { kind: 'heading'; label: string }
  | { agent: boolean; indent: boolean; isDefault: boolean; kind: 'row'; label: string; path: string; value: string }

/**
 * A field nothing was entered in and the schema gives no default: its label, its key path (dotted,
 * as the payload has it) and the labels of the objects it sits in, outermost first. The parents are
 * what tell two fields of the same name apart ("Name" under "authn" and under "snowplow").
 */
export interface UnsetField {
  label: string
  parents: string[]
  path: string
}

/**
 * What a section holds: `set` has a value the person entered, `defaults` only values left at their
 * default, `none` has no value at all (the blueprint's defaults apply).
 */
export type GroupState = 'defaults' | 'none' | 'set'

export interface ReviewGroup {
  /** the section id the Edit link returns to (`__general__` for the top-level values) */
  id: string
  /** the group is a field Agentiko drafted */
  agent: boolean
  /** values left at their default in this group */
  defaults: number
  rows: ReviewRow[]
  /** values the person set in this group */
  set: number
  state: GroupState
  title: string
  /** optional fields with no value and no default, by label */
  unset: string[]
  /** the same fields with their key paths and parents */
  unsetFields: UnsetField[]
}

export interface ReviewModel {
  /** values equal to the schema's default */
  defaults: number
  groups: ReviewGroup[]
  /** values the person set: everything shown that is not a default */
  set: number
  /** the top-level fields with a value */
  topLevel: number
  /** fields left unset, in every section */
  unset: number
  /** how many of those Agentiko drafted */
  authored: number
}

export interface ReviewInput {
  agentKeys?: readonly string[]
  fieldLabels?: FieldLabelRegistry | undefined
  hide?: readonly string[] | undefined
  optionLabels?: OptionRegistry | undefined
  schema?: JSONSchema4 | undefined
  secretPaths?: readonly SecretPath[] | undefined
  values: Record<string, unknown>
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * The value with nothing-entered removed at every depth: empty strings, lists and objects, and
 * `undefined`. A section the person never opened arrives as an object whose keys are all
 * `undefined` — it serialises to `{}` and is not "nothing" to a shallow check. `undefined` when
 * the whole value is empty.
 */
export const pruneEmpty = (value: unknown): unknown => {
  if (value === undefined || value === null || value === '') { return undefined }
  if (Array.isArray(value)) {
    const kept = value.map(pruneEmpty).filter((each) => each !== undefined)
    return kept.length ? kept : undefined
  }
  if (typeof value === 'object') {
    const kept = Object.entries(value as Record<string, unknown>)
      .map(([key, each]) => [key, pruneEmpty(each)] as const)
      .filter(([, each]) => each !== undefined)
    return kept.length ? Object.fromEntries(kept) : undefined
  }
  return value
}

/** What a row is called: the schema's title, else the label the field widget registered, else the key said as words. */
const titleOf = (fieldLabels: FieldLabelRegistry | undefined, path: readonly string[], node: JSONSchema4 | undefined, key: string): string => labelForPath([...path, key], key, node, fieldLabels)

const itemsNode = (node: JSONSchema4 | undefined): JSONSchema4 | undefined =>
  (node?.items && !Array.isArray(node.items) ? node.items : undefined)

/** A schema's default at a path of keys, or undefined when it has none there (rows of a list have none). */
export const defaultAt = (defaults: unknown, path: readonly (string | number)[]): unknown =>
  path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), defaults)

/** The default list's entry at a position, or undefined when the default holds no list there or no entry at that position. */
const defaultEntryAt = (defaults: unknown, path: readonly string[], index: number): unknown => {
  const list = defaultAt(defaults, path)
  return Array.isArray(list) ? list[index] : undefined
}

/**
 * Whether a value is the schema's default at its path: the one notion of "default" the form shares
 * with the Review step (its "default" mark) and the form's own marks (settingsSummary.ts).
 */
export const isDefaultAt = (defaults: unknown, path: readonly (string | number)[], value: unknown): boolean =>
  isEqual(value, defaultAt(defaults, path))

/**
 * A value reviewed by the label its field showed — "United States (us)" — while the payload keeps the
 * value: a `oneOf` field by its titles, an `autocomplete` / `dependencies` field by what it listed.
 * A value with no recorded label, or a label that is the value itself, reads as it is.
 */
export const labelled = (path: readonly string[], node: JSONSchema4 | undefined, registry: OptionRegistry | undefined, entry: unknown): unknown => {
  const spec = node ? getFieldOptionsSpec(node) : undefined
  const fromRegistry = registry && spec ? registry : undefined
  // A value its closed list no longer offers is not reviewed as its raw value.
  if (spec ? registry?.allows([...path], entry) === false : isGone(schemaChoices(node), entry)) {
    return goneText(fromRegistry?.labelFor([...path], entry))
  }
  if (fromRegistry && !optionLabelFor(node, entry) && fromRegistry.unchecked([...path], entry)) { return t('app.widgets.options.unchecked') }
  if (!fromRegistry && !labelledOptionsOf(node ?? {})) { return entry }
  const label = optionLabelFor(node, entry) ?? fromRegistry?.labelFor([...path], entry)
  return label && label !== String(entry) ? t('app.widgets.form.label-value', { label, value: String(entry) }) : entry
}

export const text = (value: unknown): string => {
  if (typeof value === 'boolean') { return value ? t('app.widgets.form.review-on') : t('app.widgets.form.review-off') }
  if (typeof value === 'string') { return describeDataAddress(value) ?? value }
  if (typeof value === 'number' || typeof value === 'bigint') { return String(value) }
  return JSON.stringify(value) ?? ''
}

/** Sort key of a top-level field NOT in the schema: identity (name, namespace) first. */
const identityFirst = (key: string): number => {
  if ((NAME_KEYS as readonly string[]).includes(key)) { return 0 }
  return (NAMESPACE_KEYS as readonly string[]).includes(key) ? 1 : 2
}

const orderedKeys = (node: JSONSchema4 | undefined, value: Record<string, unknown>): string[] => {
  const declared = Object.keys(node?.properties ?? {}).filter((key) => key in value)
  const rest = Object.keys(value).filter((key) => !declared.includes(key))
  return [...declared, ...rest]
}

interface Context {
  authored: ReadonlySet<string>
  counts: { defaults: number; set: number }
  defaults: unknown
  /** Inside one entry of a list of objects: whether the entry as a whole is the schema's default entry at that position (then every value in it is a default) or not (then every value in it is the person's). */
  entry?: 'default' | 'set'
  fieldLabels: FieldLabelRegistry | undefined
  registry: OptionRegistry | undefined
}

/**
 * The rows of one object. A nested object is a sub-heading named by the titles down to it
 * ("Resources · requests") with its values indented under it; a heading is written once, before the
 * first value that stands under it. An object's own values come first and its nested objects after
 * them, so nothing has to be headed a second time.
 */
const walkObject = (ctx: Context, node: JSONSchema4 | undefined, value: Record<string, unknown>, path: string[], trail: string[], out: ReviewRow[]): void => {
  // The section's own values need no heading; every nested object's do.
  const nested = trail.length > 0
  let headed = !nested
  const heading = () => {
    if (!headed) {
      out.push({ kind: 'heading', label: trail.join(' · ') })
      headed = true
    }
  }
  const leaf = (label: string, at: string[], child: JSONSchema4 | undefined, shown: unknown, raw: unknown, judged = ctx.entry) => {
    heading()
    const isDefault = judged ? judged === 'default' : isDefaultAt(ctx.defaults, at, raw)
    ctx.counts[isDefault ? 'defaults' : 'set'] += 1
    out.push({ agent: at.length === 1 && ctx.authored.has(at[0]), indent: nested, isDefault, kind: 'row', label, path: at.join('.'), value: Array.isArray(shown) ? shown.map(text).join(', ') : text(labelled(at, child, ctx.registry, shown)) })
  }

  const isNested = (key: string) => {
    const entry = value[key]
    return isRecord(entry) || (Array.isArray(entry) && entry.some(isRecord))
  }
  const keys = orderedKeys(node, value)

  for (const key of [...keys.filter((each) => !isNested(each)), ...keys.filter(isNested)]) {
    const child = node?.properties?.[key]
    const entry = value[key]
    const label = titleOf(ctx.fieldLabels, path, child, key)
    const at = [...path, key]
    if (isRecord(entry)) {
      walkObject(ctx, child, entry, at, [...trail, label], out)
    } else if (Array.isArray(entry) && entry.some(isRecord)) {
      entry.forEach((item, index) => {
        const itemLabel = `${label} · ${index + 1}`
        // An entry of a list is judged as a whole against the default list's entry at the same position: equal is a default, and an added or
        // changed one is the person's (its values are not split into defaults and set ones).
        const judged = ctx.entry ?? (isEqual(item, defaultEntryAt(ctx.defaults, at, index)) ? 'default' : 'set')
        const inEntry = { ...ctx, entry: judged }
        if (isRecord(item)) {
          walkObject(inEntry, itemsNode(child), item, [...at, String(index)], [...trail, itemLabel], out)
        } else {
          leaf(itemLabel, [...at, String(index)], itemsNode(child), item, item, judged)
        }
      })
    } else if (Array.isArray(entry)) {
      leaf(label, at, child, entry.map((each) => labelled(at, child, ctx.registry, each)), entry)
    } else {
      leaf(label, at, child, entry, entry)
    }
  }
}

/** The fields under `node` that hold no value, and have none to fall back on, with their paths and parents. */
const unsetFieldsOf = (node: JSONSchema4 | undefined, value: unknown, path: string[], parents: string[], skip: (path: string[], key: string) => boolean, out: UnsetField[]): void => {
  for (const [key, child] of Object.entries(node?.properties ?? {})) {
    if (skip(path, key)) { continue }
    const at = [...path, key]
    const here = isRecord(value) ? value[key] : undefined
    if (isGroup(child)) {
      unsetFieldsOf(child, here, at, [...parents, titleOf(undefined, path, child, key)], skip, out)
    } else if (here === undefined) {
      out.push({ label: titleOf(undefined, path, child, key), parents, path: at.join('.') })
    }
  }
}

export const buildReview = ({ agentKeys, fieldLabels, hide, optionLabels, schema, secretPaths, values }: ReviewInput): ReviewModel => {
  const authored = new Set(agentKeys ?? [])
  const hidden = hide ?? []
  // A secret field (`format: password` / `writeOnly`) is confirmed as present, never redisplayed.
  const masked = maskSecretPaths(values, [...secretFieldPaths(schema), ...(secretPaths ?? [])])
  // Nothing entered is nothing to review: an empty string, list or object (a section the person
  // never opened) is left out, and so is an empty leaf inside one.
  const shown: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(masked)) {
    const kept = key === '__owner' ? undefined : pruneEmpty(value)
    if (kept !== undefined) { shown[key] = kept }
  }
  const ctx: Context = { authored, counts: { defaults: 0, set: 0 }, defaults: schema ? getDefaultsFromSchema(schema) : {}, fieldLabels, registry: optionLabels }
  const properties: Record<string, JSONSchema4> | undefined = schema?.properties
  // A field a `displayingDependencies` entry hides is not on the form, so it is not "not set" either.
  const hiddenNow = new Set(hiddenPaths(schema, values).map((path) => path.join('.')))
  const skip = (path: string[], key: string) => hidden.includes(key) || hiddenNow.has([...path, key].join('.'))
  const hiddenGroups = [...hiddenNow].filter((path) => !path.includes('.'))
  const groups: ReviewGroup[] = []

  const located = properties ? locationKeys(properties, hidden) : []
  const loose = Object.keys(shown).filter((key) => !(properties?.[key] && isGroup(properties[key])) && !located.includes(key))
  const identity = Object.keys(shown).filter((key) => located.includes(key))
  loose.sort((left, right) => {
    const declared = (key: string) => Object.keys(properties ?? {}).indexOf(key)
    if (declared(left) >= 0 && declared(right) >= 0) { return declared(left) - declared(right) }
    if (declared(left) >= 0 || declared(right) >= 0) { return declared(left) >= 0 ? -1 : 1 }
    return identityFirst(left) - identityFirst(right)
  })

  const sections = properties
    ? formSections(properties, hidden, hiddenGroups)
    : [{ id: GENERAL_SECTION, label: t('app.widgets.form.review-values') }]
  // A form with one section has no section to name: its group is the form's values.
  const lone = sections.length < 2
  const isLoose = (id: string) => id === GENERAL_SECTION || id === LOCATION_SECTION
  const loneLabel = t('app.widgets.form.review-values')
  const general = sections.find((section) => section.id === GENERAL_SECTION)
  if (!general && loose.length) { sections.unshift({ id: GENERAL_SECTION, label: t('app.widgets.form.top-level') }) }

  for (const section of sections) {
    const rows: ReviewRow[] = []
    const unsetFields: UnsetField[] = []
    const before = { ...ctx.counts }
    const title = lone && isLoose(section.id) ? loneLabel : section.label
    if (isLoose(section.id)) {
      // "Name and location" holds the name and namespace, "General" the other loose values.
      const keys = section.id === LOCATION_SECTION ? identity : loose
      const own = Object.fromEntries(keys.map((key) => [key, shown[key]]))
      const declared = Object.entries(properties ?? {})
      walkObject(ctx, { properties: Object.fromEntries(declared.filter(([key]) => keys.includes(key))) }, own, [], [], rows)
      const inSection = (key: string) => (section.id === LOCATION_SECTION ? located.includes(key) : !located.includes(key))
      const looseNode: JSONSchema4 = { properties: Object.fromEntries(declared.filter(([key, child]) => !isGroup(child) && inSection(key))) }
      unsetFieldsOf(looseNode, own, [], [], skip, unsetFields)
    } else {
      const entry = shown[section.id]
      if (isRecord(entry)) { walkObject(ctx, properties?.[section.id], entry, [section.id], [], rows) }
      unsetFieldsOf(properties?.[section.id], entry, [section.id], [], skip, unsetFields)
    }
    if (rows.length || unsetFields.length) {
      const set = ctx.counts.set - before.set
      const defaults = ctx.counts.defaults - before.defaults
      let state: GroupState = 'none'
      if (set) {
        state = 'set'
      } else if (defaults) {
        state = 'defaults'
      }
      groups.push({ agent: authored.has(section.id), defaults, id: section.id, rows, set, state, title, unset: unsetFields.map(({ label }) => label), unsetFields })
    }
  }

  const topKeys = Object.keys(shown)
  return {
    authored: topKeys.filter((key) => authored.has(key)).length,
    defaults: ctx.counts.defaults,
    groups,
    set: ctx.counts.set,
    topLevel: topKeys.length,
    unset: groups.reduce((total, group) => total + group.unsetFields.length, 0),
  }
}

/** The verb of the write the Review will send, as what the person is doing. */
export type ReviewVerb = 'create' | 'update' | undefined

export const reviewVerbOf = (httpVerb: string | undefined): ReviewVerb => {
  if (httpVerb === 'POST') { return 'create' }
  if (httpVerb === 'PUT' || httpVerb === 'PATCH') { return 'update' }
  return undefined
}

const stringAt = (values: Record<string, unknown>, ...path: string[]): string | undefined => {
  const found = path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), values)
  return typeof found === 'string' && found.trim() ? found : undefined
}

/**
 * What the Review says will happen to what: "Create orders-db in team-payments". Every piece comes
 * from what the form has: the verb of the action it will run, and the name and namespace the person
 * entered (a `name` / `namespace` field or the portal's `__composition_name__` /
 * `__composition_namespace__`, or `metadata.name` / `metadata.namespace`). A piece the form
 * does not have is left out, and the title that remains says only what is true: with no name, the
 * verb alone; with no verb either, what the page is.
 */
export const reviewTitle = (verb: ReviewVerb, values: Record<string, unknown>): string => {
  const name = nameIn(values)
  const namespace = [...NAMESPACE_KEYS.map((key) => stringAt(values, key)), stringAt(values, 'metadata', 'namespace')].find(Boolean)
  if (!verb) { return t('app.widgets.form.review-title') }
  if (!name) { return t(verb === 'create' ? 'app.widgets.form.review-title-create' : 'app.widgets.form.review-title-update') }
  if (!namespace) { return t(verb === 'create' ? 'app.widgets.form.review-title-create-name' : 'app.widgets.form.review-title-update-name', { name }) }
  return t(verb === 'create' ? 'app.widgets.form.review-title-create-in' : 'app.widgets.form.review-title-update-in', { name, namespace })
}
