import type { JSONSchema4 } from 'json-schema'
import { cloneDeep, omit } from 'lodash'

import type { SecretPath } from '../../utils/secretFields'
import { pathsOverlap } from '../../utils/secretJq'

type Values = Record<string, unknown>

export interface RootHidden {
  /** `propertiesToHide` */
  hide: readonly string[] | undefined
  schema: JSONSchema4 | undefined
  secretPaths: readonly SecretPath[]
  /** `widgetData.initialValues` of the answer the form was opened with: what the page computed, never a draft */
  server: Values | undefined
}

/** The root fields of the schema the page hides, secret ones left out: a secret never comes from the page. */
const hiddenKeys = ({ hide, schema, secretPaths }: RootHidden): string[] =>
  (hide ?? []).filter((key) => !!schema?.properties?.[key] && !secretPaths.some((secret) => pathsOverlap([key], secret)))

/**
 * A field in `propertiesToHide` is not drawn, so antd does not register it and a submit's values lack it. The page gives it a value
 * (`initialValues`) so that it goes with the submit: added here from the page's own values only. Whatever a saved draft or an Agentiko
 * draft holds under a hidden name is dropped, because the person never saw it.
 */
export const withRootHidden = (values: Values, hidden: RootHidden): Values => {
  const keys = hiddenKeys(hidden)
  if (keys.length === 0) { return values }
  const given = keys.flatMap((key) => {
    const value = hidden.server?.[key]
    return value === undefined || value === null ? [] : [[key, cloneDeep(value)] as const]
  })
  return { ...omit(values, keys), ...Object.fromEntries(given) }
}

/** The strings anywhere in a part of an action: where its `${…}` expressions are. */
const stringsIn = (node: unknown): string[] => {
  if (typeof node === 'string') { return [node] }
  return typeof node === 'object' && node !== null ? Object.values(node).flatMap(stringsIn) : []
}

/**
 * The hidden fields an action's writes read and that have no value: `.json.<name>` with no `//` fallback of its own. Sent anyway, the
 * object's name or a value would be `null` or the text "undefined", so the caller sends nothing and says so.
 */
export const missingHidden = (action: object, values: Values, hidden: RootHidden): string[] => {
  const { ops, payloadToOverride } = action as { ops?: unknown; payloadToOverride?: unknown }
  const expressions = stringsIn([ops, payloadToOverride])
  return hiddenKeys(hidden).filter((key) => {
    if (values[key] !== undefined && values[key] !== '') { return false }
    const read = new RegExp(`\\.json\\.${key.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![A-Za-z0-9_])(?![\\s)]*//)`, 'u')
    return expressions.some((expression) => read.test(expression))
  })
}
