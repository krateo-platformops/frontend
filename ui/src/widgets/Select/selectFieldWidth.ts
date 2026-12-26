/**
 * The width of the multiple Select's field. With nothing chosen it stays at FIELD_MIN_WIDTH, so the row does not move while nobody has
 * picked anything. Once values are chosen each is a pill that never wraps, so the field is as wide as the prefix, the pills, the close
 * mark and the caret, at least FIELD_MIN_WIDTH and at most FIELD_MAX_WIDTH (the field still shrinks with a narrower row: its `minWidth` is 0).
 * Labels are drawn in the mono face, about 7.4px a character at 12px: the figure the popup's width uses too.
 */
export const FIELD_MIN_WIDTH = 170
export const FIELD_MAX_WIDTH = 460
const CHAR_WIDTH = 7.4
/** A pill's padding, border, the gap before its remove mark, the mark itself and the space after it. */
const PILL_CHROME = 34
/** The caret and the control's own padding. */
const CONTROL_CHROME = 40

export const chosenFieldWidth = (labels: readonly string[], prefix?: string): number => {
  if (labels.length === 0) { return FIELD_MIN_WIDTH }
  const pills = labels.reduce((sum, label) => sum + label.length * CHAR_WIDTH + PILL_CHROME, 0)
  const width = Math.ceil((prefix?.length ?? 0) * CHAR_WIDTH + pills + CONTROL_CHROME)
  return Math.min(FIELD_MAX_WIDTH, Math.max(FIELD_MIN_WIDTH, width))
}

/**
 * The width of the field while nothing is chosen: its own words ("All owners", the placeholder) are the first thing a person reads and are
 * not cut, so it is as wide as the prefix and that text and the caret, at least FIELD_MIN_WIDTH and at most FIELD_MAX_WIDTH, as with a choice.
 */
export const idleFieldWidth = (text: string, prefix?: string): number => {
  const width = Math.ceil(((prefix?.length ?? 0) + text.length) * CHAR_WIDTH + CONTROL_CHROME)
  return Math.min(FIELD_MAX_WIDTH, Math.max(FIELD_MIN_WIDTH, width))
}

/** The field's width: a summary keeps the minimum; nothing chosen is as wide as its own words; chosen values as wide as their pills. */
export const fieldWidthOf = ({ idleText, labels, prefix, summary }: { idleText: string; labels: readonly string[]; prefix?: string; summary: boolean }): number => {
  if (summary) { return FIELD_MIN_WIDTH }
  return labels.length === 0 ? idleFieldWidth(idleText, prefix) : chosenFieldWidth(labels, prefix)
}
