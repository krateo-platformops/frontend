import type { RowAction } from '../../components/RowActions'

/**
 * The row actions of a table whose `buttons` display folded into the menu because the buttons would cover the data (a phone). An
 * action marked `inline` is the quiet link in the buttons display; in the menu display `inline` means "stays beside the kebab". Folded
 * as they stand, the link would stay and the main button would go into the menu: the other way round. So the roles swap: the main
 * actions (not inline) stay beside the kebab, and the links go into the menu. If the main ones do not fit beside the first column
 * either (`fits` says so), every action goes into the menu, so the row's name is never cut off. With no inline action there is nothing
 * to swap: all of them are in the menu, as before. `folded` is whether the buttons display folded into the menu at all; if not, the actions stay as written.
 */
export const foldedRowActions = (actions: RowAction[], folded: boolean, fits: (beside: RowAction[]) => boolean): RowAction[] => {
  if (!folded || !actions.some((action) => action.inline)) { return actions }
  const swapped = actions.map((action) => ({ ...action, inline: !action.inline }))
  return swapped.some((action) => action.inline) && fits(swapped) ? swapped : actions.map((action) => ({ ...action, inline: false }))
}
