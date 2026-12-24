import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button } from 'antd'
import type { ReactNode } from 'react'

import AgentikoBrandScope from '../../components/Agentiko/AgentikoBrandScope'
import { AgentikoMark, LockIcon } from '../../components/Agentiko/icons'
import { useAgentikoLicensed, useAgentikoUnreachable } from '../../components/Agentiko/licence'
import { useTranslation } from '../../i18n'
import buttonStyles from '../../widgets/Button/Button.module.css'

import ReasonNote from './ReasonNote'
import type { RowAction } from './RowActions'

/**
 * What a row action draws as, given the Agentiko state: the SAME object as the Agentiko Button widget
 * (`intent: agentiko`), so a row's "Ask Agentiko" reads like the page's.
 *
 * - licensed and reachable: the gradient fill and the mark (`type: default` draws it outlined, as the Button does);
 * - not licensed: outlined and neutral with a lock, still live (its action opens the rail on the licence panel),
 *   and a reason that a keyboard reaches;
 * - licensed but the probe says it cannot be driven: disabled, with that reason.
 * Without `intent: agentiko` this is the row action as it always was.
 */
export const agentikoLook = (rowAction: RowAction, licensed: boolean, unreachable: boolean, t: (key: 'app.agentiko.availability.unavailable-now' | 'app.agentiko.row-action.locked') => string) => {
  if (rowAction.intent !== 'agentiko') { return { agentiko: false as const } }
  const locked = !licensed
  const unavailable = licensed && unreachable
  let reason: string | undefined
  if (unavailable) {
    reason = t('app.agentiko.availability.unavailable-now')
  } else if (locked) {
    reason = t('app.agentiko.row-action.locked')
  }
  return {
    agentiko: true as const,
    className: locked || rowAction.type === 'default' ? undefined : buttonStyles.agentiko,
    disabled: unavailable,
    icon: locked ? <LockIcon size={14} /> : <AgentikoMark size={16} />,
    reason,
    type: locked || rowAction.type === 'default' ? ('default' as const) : ('primary' as const),
  }
}

const useAgentikoRowAction = (rowAction: RowAction) => {
  const { t } = useTranslation()
  return agentikoLook(rowAction, useAgentikoLicensed(), useAgentikoUnreachable(), t)
}

/**
 * One row action as a button: a plain one (the first primary, the rest default, `danger` as danger), the inline link
 * (`link`), or the Agentiko entry point. The disabled state and its reason ride on ReasonNote either way.
 * Neither a click nor the Enter/Space that activates it reaches the row: the row's own onKeyDown would navigate
 * and preventDefault the button's click away.
 */
const RowActionButton = ({ children, defaultType, iconNode, link, onFire, rowAction, size, title }: {
  children: ReactNode
  defaultType: 'primary' | 'default'
  iconNode?: ReactNode
  link?: boolean
  onFire: () => void
  rowAction: RowAction
  size: 'small' | 'middle'
  /** The full words, when `children` may be cut to fit. */
  title?: string
}) => {
  const agentiko = useAgentikoRowAction(rowAction)
  const icon = iconNode ?? (rowAction.icon ? <FontAwesomeIcon icon={rowAction.icon as IconProp} /> : undefined)
  const reason = rowAction.disabled ? rowAction.disabledReason : undefined

  if (agentiko.agentiko) {
    return (
      <ReasonNote reason={agentiko.reason ?? reason}>
        <AgentikoBrandScope>
          <Button
            className={agentiko.className}
            danger={false}
            disabled={rowAction.disabled || agentiko.disabled}
            icon={agentiko.icon}
            onClick={(event) => { event.stopPropagation(); onFire() }}
            onKeyDown={(event) => { event.stopPropagation() }}
            size={size}
            title={title}
            type={agentiko.type}
          >
            {children}
          </Button>
        </AgentikoBrandScope>
      </ReasonNote>
    )
  }

  return (
    <ReasonNote reason={reason}>
      <Button
        danger={rowAction.danger}
        disabled={rowAction.disabled}
        icon={icon}
        onClick={(event) => { event.stopPropagation(); onFire() }}
        onKeyDown={(event) => { event.stopPropagation() }}
        size={size}
        title={title}
        type={link ? 'link' : rowAction.type ?? defaultType}
      >
        {children}
      </Button>
    </ReasonNote>
  )
}

export default RowActionButton
