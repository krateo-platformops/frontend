import type { JSONSchema4 } from 'json-schema'

import { isSecretArrayNode, isSecretSchemaNode } from '../../utils/secretFields'

import { isChipList } from './chipRules'
import { getFieldOptionsSpec } from './fieldOptions'
import { getSuggestionGroups } from './utils'

/**
 * The schema shapes SchemaFields' `controlFor` chooses a control by, as predicates over a node.
 */

/** A map whose values are secret strings (`additionalProperties: { type: string, format: password }`). */
export const isSecretMapNode = (node: JSONSchema4): boolean =>
  node.type === 'object' && !node.properties && typeof node.additionalProperties === 'object'
  && isSecretSchemaNode(node.additionalProperties)

/**
 * Whether a list is drawn as chips: plain strings or numbers, and not a list the controls before it
 * take first (a secret one, a live or suggested catalogue). The chips' rule is added by the same
 * test, so a list that is not chips is not checked as if it were — and a secret is never echoed in
 * a message.
 */
export const usesChips = (node: JSONSchema4): boolean =>
  isChipList(node) && !isSecretArrayNode(node) && !getFieldOptionsSpec(node) && !getSuggestionGroups(node)

/** A map with a schema for its values and no fixed keys — edited as key → value rows. */
export const isTypedMap = (node: JSONSchema4): boolean => {
  const values = node.additionalProperties
  return node.type === 'object' && !node.properties && typeof values === 'object'
    && typeof values.type === 'string' && values.type !== 'object' && values.type !== 'array'
}

/**
 * A node with no `type` that still says it holds an object — `x-kubernetes-preserve-unknown-fields`
 * or `additionalProperties` alone, the way a CRD types an open `extras` map. It used to fall
 * through to the text input, so `{"tier":"gold"}` was submitted as that STRING. (A typeless
 * `x-kubernetes-int-or-string` stays a text input: its value is a scalar.)
 */
export const isUntypedObject = (node: JSONSchema4): boolean =>
  node.type === undefined && (node['x-kubernetes-preserve-unknown-fields'] === true
    || node.additionalProperties === true || typeof node.additionalProperties === 'object')

/**
 * A map whose values have no declared type: `additionalProperties: true` or an untyped schema for them, a
 * CRD's `x-kubernetes-preserve-unknown-fields` object, or a bare `type: object`. (A map whose values
 * are objects or lists is not one: rows cannot hold them.)
 */
export const isFreeMap = (node: JSONSchema4): boolean => {
  const values = node.additionalProperties
  if (node.properties || node.type === 'array' || (node.type !== undefined && node.type !== 'object')) { return false }
  if (values === false || (typeof values === 'object' && values.type !== undefined)) { return false }
  return node.type === 'object' || node['x-kubernetes-preserve-unknown-fields'] === true || values === true || typeof values === 'object'
}

/**
 * Whether the field is edited as rows with a YAML alternative: a map (not of secrets, whose values
 * YAML would show in clear) or a list of objects with no declared fields. Its rule refuses a submit
 * while the YAML typed does not parse.
 */
export const usesYaml = (node: JSONSchema4): boolean =>
  !isSecretMapNode(node) && (isTypedMap(node) || isFreeMap(node)
    || (node.type === 'array' && !Array.isArray(node.items) && node.items?.type === 'object' && !node.items.properties))
