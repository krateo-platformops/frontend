import type { DefaultOptionType } from 'antd/es/select'

import styles from './Form.module.css'
import type { SuggestionGroup } from './utils'
import { suggestionSearchText } from './utils'

/**
 * Turns normalised suggestion groups into antd options.
 *
 * Two things the plain `{ label, value }` pair cannot carry, both of which the catalogue needs:
 *
 * - The SECOND LINE. A suggestion is only useful if the reader can tell what it is without
 *   already knowing — a metric name alone ("k8s.pod.memory.working_set") says less than the
 *   same name over its unit. So `label` is a ReactNode, name over muted description.
 * - The SEARCH TEXT. Because `label` is a node, antd's `optionFilterProp` has nothing to match
 *   on, and matching `value` alone would make the description unsearchable. `title` carries the
 *   flattened label+value+description that `filterSuggestion` matches — and, being the native
 *   `title` attribute, it doubles as the hover tooltip for an entry the row has to truncate.
 *
 * A single ungrouped bucket stays flat (no optgroup heading for a list that has only one).
 */
export const suggestionOptions = (groups: SuggestionGroup[]): DefaultOptionType[] => {
  const optionFor = (entry: SuggestionGroup['entries'][number]): DefaultOptionType => ({
    label: (
      <span className={styles.optionLabel}>
        <span className={styles.optionMain}>{entry.label ?? entry.value}</span>
        {entry.description ? <span className={styles.optionDesc}>{entry.description}</span> : null}
      </span>
    ),
    title: suggestionSearchText(entry),
    value: entry.value,
  })

  if (groups.length === 1 && !groups[0].group) {
    return groups[0].entries.map(optionFor)
  }

  return groups.map((bucket) => ({
    label: bucket.group ?? 'Other',
    options: bucket.entries.map(optionFor),
  }))
}

/** Substring match over a suggestion's flattened search text (see `suggestionOptions`). */
export const filterSuggestion = (input: string, option?: DefaultOptionType): boolean =>
  typeof option?.title === 'string' && option.title.includes(input.trim().toLowerCase())
