import { resolveMessage } from '../i18n'

import type { GatedAction } from './gatedActions'

/**
 * What a gated action is called in the viewer's language: the entry's `labelKey` through the catalog, `label` as the fallback, and
 * `fallback` (the text a refusal carried) when the entry has no label at all. Undefined when there is nothing to say.
 */
export const gatedLabelOf = (entry: Pick<GatedAction, 'label' | 'labelKey'> | undefined, fallback?: string): string | undefined => {
  const literal = entry?.label ?? fallback
  if (entry?.labelKey) { return resolveMessage(entry.labelKey, { literal, source: 'gated action' }) }

  return literal
}

/** One name of a capability, as the platform's names list carries it: names only, no level and no match, so it can gate nothing. */
export interface GatedLabel { capability: string; label?: string; labelKey?: string }

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined)

/** The entries that have a capability and a name; anything else in the list is left out, quietly. */
export const parseGatedLabels = (parsed: readonly unknown[]): GatedLabel[] => parsed.flatMap((one) => {
  if (typeof one !== 'object' || one === null) { return [] }
  const { capability, label, labelKey } = one as Record<string, unknown>
  const named = { capability: text(capability), label: text(label), labelKey: text(labelKey) }
  if (named.capability === undefined || (named.label === undefined && named.labelKey === undefined)) { return [] }
  return [{ capability: named.capability, ...(named.label === undefined ? {} : { label: named.label }), ...(named.labelKey === undefined ? {} : { labelKey: named.labelKey }) }]
})
