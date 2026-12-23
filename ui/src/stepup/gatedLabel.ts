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
