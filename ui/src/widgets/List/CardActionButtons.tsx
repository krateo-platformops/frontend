import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { RowActionButton, type RowAction } from '../../components/RowActions'

import { interpolate } from './itemTemplate'

/**
 * The buttons of a card's footer. A card action's `label` and `icon` may carry `{path}` placeholders, resolved
 * against the row like the itemTemplate's own slots, so one template can say "Install" on one card and
 * "Configure" on another (the Marketplace: an installed chart). A static label has no placeholder and resolves
 * to itself. A label that resolves EMPTY leaves that row without the button: an empty <button> has no name to
 * announce and nothing to say.
 */
export const cardActionButtons = (rowActions: RowAction[], item: Parameters<typeof interpolate>[1], fire: (actionId: string) => void) =>
  rowActions.flatMap((rowAction, actionIndex) => {
    const label = interpolate(rowAction.label, item)
    const icon = interpolate(rowAction.icon, item)
    if (!label) { return [] }
    return [(
      // #81 §0.1: card-row action (e.g. the Blueprints grid "Create") was `small` and read
      // undersized in the card footer; `middle` matches the detail-page action buttons.
      <RowActionButton
        defaultType={actionIndex === 0 ? 'primary' : 'default'}
        iconNode={icon ? <FontAwesomeIcon icon={icon as IconProp} /> : undefined}
        key={rowAction.actionId}
        onFire={() => { fire(rowAction.actionId) }}
        rowAction={rowAction}
        size='middle'
      >
        {label}
      </RowActionButton>
    )]
  })
