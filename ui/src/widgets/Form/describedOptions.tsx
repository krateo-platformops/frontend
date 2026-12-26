import type { DefaultOptionType } from 'antd/es/select'

import styles from './Form.module.css'

/**
 * The options of a Select that carry a `description`: the ONE place that draws them.
 *
 * The list shows the title with the description as a muted second line, and the search matches the title AND the description (and, where the
 * caller asks, the value). What is chosen shows the title only: the Select is given `optionLabelProp={CHOSEN_LABEL_PROP}`, which reads the
 * plain title kept on each option. An option with no description is its title alone, as before.
 *
 * The search text lives in a property of its own (`searched`, lower case). antd writes an option's `title` as the native tooltip of the row and of
 * the chip, so `title` holds the plain title (on the row and on the chip), and the row's own text carries the title and the description (" – "), so a second line that is cut can be read.
 */

/** The property that holds the lower-case text a search is matched against. */
const SEARCHED = 'searched'

/** What the Select reads for the chosen entry (a chip, or the closed single choice): the title, without the second line. */
export const CHOSEN_LABEL_PROP = 'chosen'

export interface DescribedOption {
  description?: string | undefined
  label: string
  value: string | number | boolean
}

interface Rows {
  /** Draw every option as a title over a description line, even one with no description (the options a RESTAction lists). */
  rowForBare?: boolean
  /** Match the search on the value too. */
  searchValue?: boolean
}

/** The text a search is matched against, lower case. */
export const searchTextOf = (option: DescribedOption, searchValue: boolean): string =>
  [option.label, searchValue ? String(option.value) : '', option.description ?? ''].join(' ').toLowerCase()

/** One option for antd: the row, the text the search matches, and the plain title the chosen entry shows. Whatever else the option carries stays on it. */
export const describedOption = <T extends DescribedOption>(option: T, rows: Rows = {}): DefaultOptionType => {
  const { description, label } = option
  const row = description || rows.rowForBare
    ? (
      <span className={styles.optionLabel} title={description ? `${label} – ${description}` : undefined}>
        <span className={styles.optionMain}>{label}</span>
        {description ? <span className={styles.optionDesc}>{description}</span> : null}
      </span>
    )
    : label
  const searched = description || rows.searchValue ? { [SEARCHED]: searchTextOf(option, rows.searchValue === true) } : {}
  return { ...option, [CHOSEN_LABEL_PROP]: label, label: row, title: label, ...searched } as DefaultOptionType
}

export const describedOptions = <T extends DescribedOption>(options: readonly T[], rows: Rows = {}): DefaultOptionType[] => options.map((option) => describedOption(option, rows))

/** The search of a Select over described options: the `searched` text where an option has a description (or the caller searches values), else its label. */
export const filterDescribed = (input: string, option?: DefaultOptionType): boolean => {
  const plain = typeof option?.label === 'string' ? option.label.toLowerCase() : ''
  const text = typeof option?.[SEARCHED] === 'string' ? option[SEARCHED] : plain
  return text.includes(input.trim().toLowerCase())
}

/** The options of a bare `enum` (strings and numbers; any other entry is not an option), through the same helper so the chosen entry reads the same prop. */
export const enumOptions = (values: readonly unknown[] | undefined): DefaultOptionType[] => describedOptions(
  (values ?? []).filter((value): value is string | number => typeof value === 'string' || typeof value === 'number').map((value) => ({ label: String(value), value })),
)
