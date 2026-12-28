import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'
import { isSecretArrayNode, isSecretBlockNode, isSecretSchemaNode, SECRET_MASK } from '../../utils/secretFields'

import type { FieldPath } from './fieldDependencies'
import type { OptionRegistry } from './fieldOptions'
import { defaultAt, isDefaultAt, isRecord, labelled, pruneEmpty, text } from './reviewModel'
import { fieldLabel, hasValue } from './schemaRules'
import { isGroup } from './sections'

/**
 * What the form says about its optional settings, as data: for each one the value that will be sent,
 * and whether the person changed it from the schema's default. "Default" is the Review step's notion
 * (`isDefaultAt`, reviewModel.ts), so the form and the Review never disagree about which values were
 * left as they were. A pure function of the schema and the values, tested without rendering.
 */

/** One optional setting, said as it will be sent. */
export interface SettingChip {
  /** the value differs from the schema's default */
  changed: boolean
  key: string
  /** "Encoding: UTF8", "Owner: not set", "Resize volumes in use: Off · changed" */
  text: string
}

/** A value the field holds that the person put there, or was seeded: what a submit would send. */
const sent = (value: unknown): unknown => pruneEmpty(value)

/** The leaves under a node (a nested object's fields), each with its path and its own node. */
const leavesOf = (node: JSONSchema4, path: FieldPath, out: Array<{ node: JSONSchema4; path: FieldPath }> = []): Array<{ node: JSONSchema4; path: FieldPath }> => {
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    if (isGroup(child)) {
      leavesOf(child, [...path, key], out)
    } else {
      out.push({ node: child, path: [...path, key] })
    }
  }
  return out
}

const valueAt = (values: unknown, path: readonly (string | number)[]): unknown => defaultAt(values, path)

/** A leaf the person changed: it has a default, it holds a value, and the value is not the default. */
const changedLeaf = (defaults: unknown, path: FieldPath, value: unknown): boolean =>
  defaultAt(defaults, path) !== undefined && hasValue(value) && !isDefaultAt(defaults, path, value)

const isSecret = (node: JSONSchema4): boolean => isSecretSchemaNode(node) || isSecretArrayNode(node) || isSecretBlockNode(node)

/**
 * The paths of the settings changed from their defaults: a field with a default whose value now
 * differs. A field with no default has nothing to differ from, a secret is never compared (it is
 * never seeded), and a field a `displayingDependencies` entry hides is not on the form.
 */
export const changedSettings = ({ defaults, hidden, hide = [], schema, values }: {
  defaults: unknown
  hidden: readonly FieldPath[]
  hide?: readonly string[]
  schema: JSONSchema4 | undefined
  values: unknown
}): FieldPath[] => {
  if (!schema?.properties) { return [] }
  const hiddenAt = new Set(hidden.map((path) => path.join('.')))
  const out: FieldPath[] = []
  const walk = (node: JSONSchema4, path: FieldPath) => {
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      const at = [...path, key]
      if ((!path.length && hide.includes(key)) || hiddenAt.has(at.join('.'))) { continue }
      if (isGroup(child)) {
        walk(child, at)
      } else if (!isSecret(child) && changedLeaf(defaults, at, valueAt(values, at))) {
        out.push(at)
      }
    }
  }
  walk(schema, [])
  return out
}

/** How many settings under a node are changed, for the one chip of a nested object. */
const changedUnder = (defaults: unknown, node: JSONSchema4, path: FieldPath, values: unknown): number =>
  leavesOf(node, path).filter((leaf) => !isSecret(leaf.node) && changedLeaf(defaults, leaf.path, valueAt(values, leaf.path))).length

const notSet = (): string => t('app.widgets.form.optional-not-set')

/**
 * One optional setting as a chip: what will be sent for it, and "changed" when it is not the default.
 * A nested object says how many values it holds, a list how many items; a secret is never shown.
 */
export const settingChip = ({ defaults, key, node, path, registry, values }: {
  defaults: unknown
  key: string
  node: JSONSchema4
  /** the field's absolute path */
  path: FieldPath
  registry: OptionRegistry | undefined
  values: unknown
}): SettingChip => {
  const label = fieldLabel(key, node)
  const value = valueAt(values, path)
  const chip = (shown: string, changed: boolean): SettingChip => ({
    changed,
    key,
    text: t('app.widgets.form.optional-chip', { label, value: changed ? t('app.widgets.form.optional-changed', { value: shown }) : shown }),
  })
  if (isSecret(node)) { return chip(hasValue(value) ? SECRET_MASK : notSet(), false) }
  const kept = sent(value)
  if (isGroup(node)) {
    if (kept === undefined) { return chip(notSet(), false) }
    const count = leavesOf(node, path).filter((leaf) => hasValue(valueAt(values, leaf.path))).length
    return chip(t('app.widgets.form.optional-values', { count }), changedUnder(defaults, node, path, values) > 0)
  }
  if (kept === undefined) { return chip(notSet(), false) }
  if (Array.isArray(kept) && kept.some((each) => isRecord(each))) {
    return chip(t('app.widgets.form.optional-items', { count: kept.length }), false)
  }
  // A map says how many entries it holds, as a nested object says how many values: its keys are in the field.
  if (isRecord(kept)) { return chip(t('app.widgets.form.optional-values', { count: Object.keys(kept).length }), changedLeaf(defaults, path, value)) }
  const at = path.map(String)
  const shown = Array.isArray(kept)
    ? kept.map((each) => text(labelled(at, node, registry, each))).join(', ')
    : text(labelled(at, node, registry, kept))
  return chip(shown, changedLeaf(defaults, path, value))
}

/** A fold with more optional settings than this gains a filter (mockup "Long flat forms"). */
export const SEARCH_THRESHOLD = 12

/** Whether a setting's title, key or description holds what was typed (case and surrounding space ignored). */
export const settingMatches = (key: string, node: JSONSchema4, query: string): boolean => {
  const needle = query.trim().toLowerCase()
  if (!needle) { return true }
  const description = typeof node.description === 'string' ? node.description : ''
  return [fieldLabel(key, node), key, description].some((haystack) => haystack.toLowerCase().includes(needle))
}
