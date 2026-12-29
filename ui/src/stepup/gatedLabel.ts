import { DEFAULT_LOCALE, i18n, resolveMessage } from '../i18n'

import type { GatedAction } from './gatedActions'

/**
 * The catalog key of a capability the list gives no `labelKey` for: `app.stepup.action.<capability, dots as dashes>`. A platform's list
 * can name its actions in English only, and the catalog already has them. Used only when the list's `label` is the catalog's own English
 * (case aside) or there is none: a name an installation chose for itself is kept.
 */
const keyOfCapability = (capability: string, literal: string | undefined): string | undefined => {
  const key = `app.stepup.action.${capability.replace(/\./g, '-')}`
  const english: unknown = i18n.getResource(DEFAULT_LOCALE, 'translation', key)
  if (typeof english !== 'string') { return undefined }

  return literal === undefined || literal.toLowerCase() === english.toLowerCase() ? key : undefined
}

/**
 * What a gated action is called in the viewer's language: the entry's `labelKey` through the catalog (without one, the catalog's key for
 * its capability), `label` as the fallback, and `fallback` (the text a refusal carried) when the entry has no label at all. Undefined
 * when there is nothing to say.
 */
export const gatedLabelOf = (entry: (Pick<GatedAction, 'label' | 'labelKey'> & { capability?: string }) | undefined, fallback?: string): string | undefined => {
  const literal = entry?.label ?? fallback
  const key = entry?.labelKey ?? (entry?.capability === undefined ? undefined : keyOfCapability(entry.capability, literal))
  if (key) { return resolveMessage(key, { literal, source: 'gated action' }) }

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
