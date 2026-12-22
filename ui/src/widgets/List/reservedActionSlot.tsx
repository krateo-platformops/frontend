import { RowActionControls, type RowAction, type RowActionsDisplay, visibleRowActions } from '../../components/RowActions'
import type { WidgetActions } from '../../types/Widget'

import type { ItemTemplate } from './itemTemplate'
import styles from './ListView.module.css'

const width = (set: RowAction[]) => set.reduce((total, one) => total + one.label.length, 0)

/**
 * `itemTemplate.reserveActionSlot`: the widest set of actions any row draws (by the words of its labels, so it follows the
 * viewer's language), which a row with none keeps room for. Empty where the template does not ask, and on the card variants.
 */
export const widestActionSet = (
  template: ItemTemplate | undefined,
  items: unknown[],
  read: (item: unknown, key: string) => unknown,
  actions?: WidgetActions,
  unavailable?: Parameters<typeof visibleRowActions>[3],
): RowAction[] => {
  if (!template?.reserveActionSlot || template.rowVariant) { return [] }
  return items.reduce<RowAction[]>((widest, item) => {
    const own = visibleRowActions(template.rowActions ?? [], (key) => read(item, key), actions, unavailable)
    return width(own) > width(widest) ? own : widest
  }, [])
}

/** The room of that set, drawn and not seen, not reachable, and out of the accessibility tree. */
export const ReservedActionSlot = ({ display, rowActions }: { display?: RowActionsDisplay; rowActions: RowAction[] }) => (
  <span aria-hidden='true' className={styles.actionGhost} inert>
    <RowActionControls display={display} onFire={() => undefined} rowActions={rowActions} />
  </span>
)
