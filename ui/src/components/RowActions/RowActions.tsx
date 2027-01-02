import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { App, Button, Dropdown, type MenuProps, Space, Typography } from 'antd'
import { useId, useState, type ReactNode } from 'react'

import { targetFields } from '../../hooks/rowTarget'
import { useHandleAction } from '../../hooks/useHandleActions'
import { resolveMessage, useTranslation, type MessageParams } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { type LiveRows, useResumeStepUp } from '../../stepup/useResumeStepUp'
import type { ResourcesRefs, Widget, WidgetAction, WidgetActions } from '../../types/Widget'
import { useAgentikoLicensed, useAgentikoUnreachable } from '../Agentiko/licence'
import { menuTriggerClass } from '../MenuKeyboard/menuTrigger'
import { useMenuKeyboard } from '../MenuKeyboard/useMenuKeyboard'

import styles from './ReasonNote.module.css'
import RowActionButton, { agentikoLook } from './RowActionButton'

/**
 * `rowActions` — the per-row verbs of a collection widget, shared by List (`itemTemplate.rowActions`)
 * and Table (`widgetData.rowActions`, #700) so the two read the same field the same way.
 *
 * Each entry names an action in the widget's own `widgetData.actions` map; firing it dispatches that
 * action with the ROW as its payload (customPayload), so one action definition serves every row: a
 * navigate `path` of `/x/${name}` goes to that row's `name`. The descriptors are static (the same
 * verbs on every row); the row's data flows in at click time.
 *
 * Distinct from the whole-row click (List `navigateTo`, Table `rowNavigateTo`): neither a click on a
 * control nor the Enter/Space that activates one ever reaches the row.
 */
export interface RowAction {
  actionId: string
  /**
   * The item's label. On a List `card` row it may carry `{path}` placeholders resolved against the
   * row (e.g. `{actionLabel}`); a card action whose label resolves empty is not rendered. Elsewhere
   * (the kebab, `buttons` display, Table) it is shown as written.
   */
  label: string
  /**
   * The name of a field of the row that holds a catalog message KEY for this row's words, so each row's button says its own words in
   * the viewer's language (List `card` row: "Open {name}"). On a row where the field is a non-empty string the button shows that message,
   * filled from `labelParamsField`, in place of `label`, which stays the text shown where the catalog has no entry. Unset or empty: `label`.
   */
  labelKeyField?: string
  /** The name of a field of the row holding the message's ICU values: an object, or JSON text of one. */
  labelParamsField?: string
  /** Optional Font Awesome icon name for the menu item; on a List `card` row, `{path}` placeholders resolve against the row. */
  icon?: string
  /** Render the menu item in a destructive (red) style. */
  danger?: boolean
  /**
   * The button's emphasis where row actions show as buttons (a List card footer, `buttons`
   * display). Unset: the first action is primary and the rest default, as before. Set `default` on
   * the first to have no primary at all (portal UX review: a page of blueprint cards, each with a
   * filled Create, had no focal point). Ignored in the kebab menu, whose items have no emphasis.
   */
  type?: 'primary' | 'default'
  /**
   * The key of a field of the row that decides, row by row, whether this action is shown: only on a
   * row where that field is the string "true". Anything else, or no field, hides it (see
   * visibleRowActions). Unset: shown on every row.
   */
  visibleWhenKey?: string
  /**
   * The key of a field of the row that decides, row by row, whether this action is drawn disabled: on a
   * row where that field is the string "true" it stays visible but cannot be used (see visibleRowActions).
   * Any other value, or no field, leaves it enabled. Unset: never disabled.
   */
  disabledWhenKey?: string
  /** Why the action is disabled on a row, one plain sentence; shown beside the control while it is. */
  disabledReason?: string
  /**
   * The name of a field of the row that holds a catalog message KEY for this row's reason, so each row says
   * its own why in the viewer's language. On a row where the field is a non-empty string the action is drawn
   * disabled and shows that message (with `disabledReasonParamsField`'s values), in place of `disabledReason`,
   * which stays the fallback text where the catalog has no entry. An empty or missing field leaves this out.
   */
  disabledReasonKeyField?: string
  /** The name of a field of the row holding the message's ICU values: an object, or JSON text of one (a Table cell's `stringValue`). */
  disabledReasonParamsField?: string
  /**
   * Draw this action as a visible text link beside the row's kebab instead of inside it, so the one verb
   * people come to the row for ("Manage access") is one click away and the rest stay in the menu. Read in the
   * `menu` display; with no other action left the kebab is not drawn. In the `buttons` display, where every
   * verb is already a button, an inline action is drawn as the link and the others stay buttons, so a row can carry a quiet "Open" beside an outlined "Rename". Unset: the action is a menu item, as before.
   */
  inline?: boolean
  /**
   * `agentiko`: the entry point to the Agentiko agent, drawn and locked exactly as the Agentiko Button widget is: the
   * gradient fill and mark (outlined with `type: default`); with the agent unlicensed, outlined with a lock and a
   * reason, still live (its action opens the rail on the licence panel); with the agent unreachable, disabled with
   * that reason. Point `actionId` at a navigate action to `?ask=<prompt>`. In the kebab it keeps the mark or the lock
   * beside its label. Unset: an ordinary action.
   */
  intent?: 'agentiko'
  /** Set by visibleRowActions for the row being drawn: this action is disabled on it. */
  disabled?: boolean
}

/** The ICU values a row hands a message: an object, or the JSON text of one; anything else is none. */
const paramsOf = (value: unknown): MessageParams | undefined => {
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return undefined
    }
  }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as MessageParams) : undefined
}

export const findAction = (actions: WidgetActions | undefined, actionId: string): WidgetAction | undefined =>
  (actions ? (Object.values(actions).flat() as WidgetAction[]).find((candidate) => candidate.id === actionId) : undefined)
const hasValue = (value: unknown): boolean => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') && String(value).trim() !== ''

/**
 * The row actions to draw on ONE row: an entry with a `visibleWhenKey` stays only when `read(key)`
 * is the string "true" (fails closed: a missing field, or any other value, hides it); an entry
 * without one always stays. `read` is how the host reads a field of its row: a Table row's cell
 * `stringValue`, a List item's property. The first entry still left is the primary button. An action whose target the row cannot
 * fill is dropped, unless it declares a reason, in which case it stays disabled with that reason.
 */
export const visibleRowActions = (rowActions: RowAction[], read: (key: string) => unknown, actions?: WidgetActions, unavailable?: (action: WidgetAction | undefined) => string | undefined): RowAction[] =>
  rowActions
    .filter((rowAction) => rowAction.visibleWhenKey === undefined || read(rowAction.visibleWhenKey) === 'true')
    // A disabled action stays in the row (unlike a hidden one), so the person sees it and why.
    .map((rowAction): RowAction => {
      // An action on a service this install does not list, or on a public page, cannot be used: drawn disabled, with the reason.
      const cannot = unavailable?.(findAction(actions, rowAction.actionId))
      if (cannot) { return { ...rowAction, disabled: true, disabledReason: cannot } }
      const rowKey = rowAction.disabledReasonKeyField === undefined ? undefined : read(rowAction.disabledReasonKeyField)
      if (typeof rowKey === 'string' && rowKey.trim() !== '') {
        const params = paramsOf(rowAction.disabledReasonParamsField === undefined ? undefined : read(rowAction.disabledReasonParamsField))
        return { ...rowAction, disabled: true, disabledReason: resolveMessage(rowKey.trim(), { literal: rowAction.disabledReason, params }) }
      }
      return rowAction.disabledWhenKey !== undefined && read(rowAction.disabledWhenKey) === 'true' ? { ...rowAction, disabled: true } : rowAction
    })
    // An action whose target is built from the row cannot be sent on a row that cannot name its object. Where the action says why
    // (`disabledReason`, or the row's own reason key), it stays, disabled, with that reason; with no reason to give, it is not offered.
    .flatMap((rowAction): RowAction[] => {
      if (targetFields(findAction(actions, rowAction.actionId)).every((field) => hasValue(read(field.split('.')[0])))) { return [rowAction] }
      return rowAction.disabledReason ? [{ ...rowAction, disabled: true }] : []
    })

/** A row action's button type: its own `type`, else primary for the first and default for the rest. */
export const rowActionButtonType = (rowAction: RowAction, actionIndex: number): 'primary' | 'default' =>
  rowAction.type ?? (actionIndex === 0 ? 'primary' : 'default')

export type RowActionsDisplay = 'menu' | 'buttons'

/**
 * Returns the function that fires one row action: look the id up in the widget's action map and
 * dispatch it with `row` as customPayload. An id the map does not define is reported, not ignored.
 * `noun` names the widget in that report ("The list does not define an action").
 */
export const useFireRowAction = ({ actions, deniedRefIds, liveRows, noun, resourcesRefs, widget }: {
  actions?: WidgetActions
  deniedRefIds?: string[]
  /** The rows the widget holds now, so an action that waited on a step-up finds its row again by digest. */
  liveRows?: LiveRows
  noun: 'list' | 'table'
  resourcesRefs?: ResourcesRefs
  widget?: Widget
}) => {
  // `App.useApp()`, not `antd/es/app/useApp`: the same hook in the app's bundle, and the one that
  // reads the `<App>` a test renders (the `es` path resolves to a second copy of its context there).
  const { notification } = App.useApp()
  const { t } = useTranslation()
  const { handleAction } = useHandleAction()

  const fire = async (actionId: string, row: unknown, danger?: boolean, stepUpAcr?: string) => {
    const allActions = (actions ? Object.values(actions).flat() : []) as WidgetAction[]
    const action = allActions.find((candidate) => candidate.id === actionId)
    if (!action) {
      notification.error({
        description: t('app.common.row-actions.no-action', { actionId, noun: noun === 'list' ? t('app.common.row-actions.noun-list') : t('app.common.row-actions.noun-table') }),
        message: t('app.common.row-actions.error'),
      })
      return
    }
    await handleAction(action, resourcesRefs ?? { items: [] }, row as Record<string, unknown>, widget, undefined, deniedRefIds, undefined, undefined, undefined, danger, undefined, stepUpAcr)
  }
  // A row action that was waiting on a step-up reopens, for the same row, once the person is verified.
  useResumeStepUp(widget, ({ actionId, danger, row }, acr) => fire(actionId, row, danger, acr), liveRows)

  return fire
}

type MenuLook = ReturnType<typeof agentikoLook>
type ItemType = NonNullable<MenuProps['items']>[number]

/**
 * The entries of a row menu. A disabled entry says why. When two or more NEIGHBOURING entries are disabled for the same reason, that
 * reason stands once, ABOVE them, as the heading of a group set off by a divider before and after it (nothing is greyed out without
 * its reason in view); each entry still carries the reason for a screen reader as text hidden inside its own label (nothing depends on antd's <li>, which does not take an item's attributes). A single
 * entry keeps its reason under its own label. An Agentiko-licence entry keeps its own reason and never joins a group.
 */
export const menuItems = (actions: RowAction[], look: (rowAction: RowAction) => MenuLook, idPrefix: string): ItemType[] => {
  const entry = (rowAction: RowAction, hiddenReason?: string, showReason = true): ItemType => {
    const looked = look(rowAction)
    const reason = looked.agentiko ? looked.reason : rowAction.disabledReason
    let icon: ReactNode
    if (looked.agentiko) {
      icon = looked.icon
    } else if (rowAction.icon) {
      icon = <FontAwesomeIcon icon={rowAction.icon as IconProp} />
    }
    const { label: plainLabel } = rowAction
    let label: ReactNode = plainLabel
    if ((rowAction.disabled || looked.agentiko) && reason && showReason) {
      label = <>{rowAction.label}<Typography.Text className={styles.menuReason} type='secondary'>{reason}</Typography.Text></>
    } else if (hiddenReason !== undefined) {
      label = <>{rowAction.label}<span className={styles.srOnly}>{`: ${hiddenReason}`}</span></>
    }
    return {
      danger: rowAction.danger,
      disabled: rowAction.disabled || (looked.agentiko && looked.disabled),
      icon,
      key: rowAction.actionId,
      // A menu item is not a tab stop while disabled, so its reason is written where everyone reads it: under its label, or once above its group.
      label,
    }
  }
  const sharedReason = (rowAction: RowAction) => (rowAction.disabled === true && !look(rowAction).agentiko && rowAction.disabledReason ? rowAction.disabledReason : undefined)
  const items: ItemType[] = []
  let index = 0
  let groupNumber = 0
  while (index < actions.length) {
    const reason = sharedReason(actions[index])
    let end = index + 1
    if (reason !== undefined) {
      while (end < actions.length && sharedReason(actions[end]) === reason) { end += 1 }
    }
    if (reason !== undefined && end - index >= 2) {
      groupNumber += 1
      if (items.length > 0) { items.push({ type: 'divider' }) }
      items.push({
        children: actions.slice(index, end).map((rowAction) => entry(rowAction, reason, false)),
        className: styles.reasonGroup,
        key: `${idPrefix}-group-${groupNumber}`,
        label: <span className={styles.reasonHeading}>{reason}</span>,
        type: 'group',
      })
      if (end < actions.length) { items.push({ type: 'divider' }) }
    } else {
      for (let i = index; i < end; i += 1) { items.push(entry(actions[i])) }
    }
    index = end
  }
  return items
}

/**
 * The row's action control: a kebab (⋯) menu (`menu`, the default) or antd Buttons in declared
 * order, the first primary unless an entry sets its own `type`, and a `danger` entry as danger (`buttons`). One Space holding the
 * buttons, not one slot per button, so a host that separates its slots (antd List.Item `actions`)
 * draws no divider between two verbs.
 *
 * Renders nothing for an empty list, so a host can place it unconditionally. `size` is the buttons'
 * (the kebab is always small): List's rows take `middle`; a Table row is one line of text, and a
 * taller control would make it taller (see Table.tsx).
 */
export const RowActionControls = ({ display, onFire, rowActions, size = 'middle' }: {
  display?: RowActionsDisplay
  onFire: (actionId: string, danger?: boolean) => void
  rowActions: RowAction[]
  size?: 'small' | 'middle'
}) => {
  const { t } = useTranslation()
  const licensed = useAgentikoLicensed()
  const unreachable = useAgentikoUnreachable()
  const reasonId = useId()
  const [menuOpen, setMenuOpen] = useState(false)
  const { giveBack, onTriggerKeyDown, trigger } = useMenuKeyboard(menuOpen, setMenuOpen)
  if (!rowActions.length) { return null }

  if (display === 'buttons') {
    return (
      <Space size='small'>
        {rowActions.map((rowAction, actionIndex) => (
          <RowActionButton defaultType={actionIndex === 0 ? 'primary' : 'default'} key={rowAction.actionId} link={rowAction.inline} onFire={() => { onFire(rowAction.actionId, rowAction.danger) }} rowAction={rowAction} size={size}>
            {rowAction.label}
          </RowActionButton>
        ))}
      </Space>
    )
  }

  const inlineActions = rowActions.filter((rowAction) => rowAction.inline)
  const menuActions = inlineActions.length ? rowActions.filter((rowAction) => !rowAction.inline) : rowActions

  const kebab = menuActions.length > 0 && (
    <Dropdown
      autoFocus
      menu={{
        items: menuItems(menuActions, (rowAction) => agentikoLook(rowAction, licensed, unreachable, t), reasonId),
        onClick: ({ domEvent, key }) => {
          // Don't let the menu click bubble to the row's navigate onClick.
          domEvent.stopPropagation()
          // The focus is on the button before the action runs: a confirmation that is cancelled returns there.
          giveBack()
          onFire(key, menuActions.find((rowAction) => rowAction.actionId === key)?.danger)
        },
      }}
      onOpenChange={setMenuOpen}
      open={menuOpen}
      trigger={['click']}
    >
      <Button
        aria-label={t('app.common.row-actions.aria')}
        className={menuTriggerClass}
        icon={<FontAwesomeIcon icon={'fa-ellipsis-vertical' as IconProp} />}
        onClick={(event) => { event.stopPropagation() }}
        onKeyDown={onTriggerKeyDown}
        ref={trigger}
        size='small'
        type='text'
      />
    </Dropdown>
  )

  // No inline action: the kebab alone, the DOM it always had.
  if (!inlineActions.length) { return kebab || null }

  return (
    <Space size='small'>
      {inlineActions.map((rowAction) => (
        <RowActionButton defaultType='default' key={rowAction.actionId} link onFire={() => { onFire(rowAction.actionId, rowAction.danger) }} rowAction={rowAction} size={size}>
          {rowAction.label}
        </RowActionButton>
      ))}
      {kebab}
    </Space>
  )
}
