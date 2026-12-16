/**
 * How the steps are laid out, decided by the room the widget's OWN container has (never the screen's: a Steps in a
 * narrow card on a wide screen is narrow):
 * - across: every step has room side by side;
 * - down: the same bar turned vertical, on the left of each step;
 * - compact: one line of thin bars and the text of the current step only (a wizard on a phone).
 * `orientation: vertical` forces down. Left unset the widget decides: across when every step fits, and not when a
 * step carries details of more than a line (a message, a script, a log), where a column is too narrow to read them.
 * `orientation: horizontal` asks for across, and a container too narrow for it falls to what `narrow` says.
 */
import type { Steps as WidgetType } from './Steps.type'

export type StepItem = WidgetType['spec']['widgetData']['items'][number]
export type StepState = NonNullable<StepItem['status']>
export type StepLayout = 'across' | 'compact' | 'down'

/** The room a step needs across (px, its gap included): a title of a few words and a line of text. */
export const MIN_STEP_WIDTH = 160
/**
 * The extra room a widget that went down needs before it goes back across. Going down lengthens the page, a vertical
 * scrollbar appears and takes ~15px of the container; without this margin that scrollbar would put the width back below
 * the limit, and the layout would flip back and forth at it (and again when a panel is dragged across the limit).
 */
export const BACK_ACROSS_MARGIN = 24
/** A description longer than this reads as more than a line in a column that narrow. */
const LONG_DESCRIPTION = 90

/** Does a step carry details a column cannot show: a long or multi-line message, or a widget of its own? */
export const hasLongDetails = (item: StepItem): boolean =>
  !!item.resourceRefId || (item.description ?? '').length > LONG_DESCRIPTION || (item.description ?? '').includes('\n')

/** Does a step have any detail at all under its title? */
export const hasDetails = (item: StepItem): boolean => !!(item.description || item.time || item.link || item.resourceRefId)

export const stepLayout = ({ hasNow, items, narrow, orientation, previous, width }: {
  hasNow: boolean
  items: readonly StepItem[]
  narrow?: 'current' | 'down'
  orientation?: 'horizontal' | 'vertical'
  /** The layout drawn before this one: a widget that is not across needs a margin of room to go back. */
  previous?: StepLayout
  /** The container's measured width; 0 until it has one, and then the room is taken as enough. */
  width: number
}): StepLayout => {
  if (orientation === 'vertical') { return 'down' }
  const needed = items.length * MIN_STEP_WIDTH + (previous && previous !== 'across' ? BACK_ACROSS_MARGIN : 0)
  const fits = width <= 0 || width >= needed
  if (fits) { return orientation === 'horizontal' || !items.some(hasLongDetails) ? 'across' : 'down' }
  // No room across. One line of bars needs a step to name, so a list with nothing "now" goes down; so does one whose
  // steps carry details, unless the page asked for the current step only.
  if (!hasNow) { return 'down' }
  if (narrow === 'current') { return 'compact' }
  return items.some(hasDetails) ? 'down' : 'compact'
}

/**
 * Each step's state. An item's own `status` wins; otherwise the steps before `active` are done, `active` is the step in
 * progress (or the widget's `status`), the rest are still to come. A list of items that are all `wait` has no step now.
 * A result that is not a success never moves the trail: the current step stays, marked failed.
 */
export const stepStates = ({ active, failed, items, status }: {
  active: number
  failed: boolean
  items: readonly StepItem[]
  status?: StepState
}): StepState[] => items.map((item, index) => {
  if (item.status) { return item.status }
  if (index < active) { return 'finish' }
  if (index === active) { return failed ? 'error' : (status ?? 'process') }
  return 'wait'
})
