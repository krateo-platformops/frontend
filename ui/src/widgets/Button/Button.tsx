import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Button as AntdButton, Tooltip } from 'antd'
import useApp from 'antd/es/app/useApp'
import { useContext, useEffect, useId, useRef } from 'react'

import AgentikoBrandScope from '../../components/Agentiko/AgentikoBrandScope'
import { AgentikoMark, LockIcon } from '../../components/Agentiko/icons'
import { useAgentikoCreditNote, useAgentikoLicensed, useAgentikoUnreachable } from '../../components/Agentiko/licence'
import { dismissButtonProps } from '../../components/DismissButton'
import reasonStyles from '../../components/RowActions/ReasonNote.module.css'
import { useServiceUnavailable } from '../../components/RowActions/serviceAvailability'
import { useDisabledOnTabs } from '../../components/TabDisabledNote'
import { useHandleAction } from '../../hooks/useHandleActions'
import { t, useLocale } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { useResumeStepUp } from '../../stepup/useResumeStepUp'
import { getColorCode } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'
import { InMenuContext } from '../Dropdown/InMenuContext'
import { previewSentence } from '../Form/previewSentence'

import styles from './Button.module.css'
import type { Button as WidgetType } from './Button.type'
import { useDraftCount } from './draftCount'
import { mayRunOnMount } from './mountAction'

export type ButtonWidgetData = WidgetType['spec']['widgetData']

const Button = ({ deniedRefIds, resourcesRefs, uid, widget, widgetData }: WidgetProps<ButtonWidgetData>) => {
  const { actions, ariaLabel, block, clickActionId, color, danger, disabled: authoredDisabled, disabledReason: authoredReason, drafts, ghost, icon, iconColor, intent, label, mountActionId, shape, size, tooltip, type, variant } = widgetData

  // `drafts`: the label says how many drafts the named form keeps in this browser, and the button is not there at 0.
  const draftCount = useDraftCount(drafts?.owner)
  const locale = useLocale()
  const inMenu = useContext(InMenuContext)
  const reasonId = useId()
  const { notification } = useApp()
  const licensed = useAgentikoLicensed()
  const unreachable = useAgentikoUnreachable()
  const creditNote = useAgentikoCreditNote()
  const { handleAction, isActionLoading } = useHandleAction()

  const action = Object.values(actions)
    .flat()
    .find(({ id }) => id === clickActionId)

  // A `service` action on a service this install does not list, or on a public page, is drawn disabled with the reason.
  const cannotUse = useServiceUnavailable()(action)
  // Off while the open tab is a listed one (client-side, from the page's Tabs: no request); its reason takes the place of the authored one meanwhile.
  const offOnTab = useDisabledOnTabs(widgetData.disabledOnTabs)
  // The action's ref was withheld from this person (snowplow's `allowed: false`, filtered by WidgetRenderer): a click
  // would only say "Action not permitted" and send nothing, so the button says it first, disabled with the reason (#1530).
  const deniedRef = action && 'resourceRefId' in action && action.resourceRefId ? deniedRefIds?.includes(action.resourceRefId) === true : false
  const deniedReason = deniedRef ? t('app.common.actions.denied.reason') : undefined
  const disabled = authoredDisabled || cannotUse !== undefined || deniedRef || offOnTab
  const disabledReason = cannotUse ?? deniedReason ?? (offOnTab ? widgetData.disabledOnTabsReason : undefined) ?? authoredReason

  // `mountActionId`: an action that runs ONCE, when this widget mounts, without a click. It runs only when it
  // would not ask anything (mountAction.ts); otherwise it is skipped and logged. Once per mount, however many
  // times the widget re-renders, and not again for a StrictMode double effect.
  const mountAction = mountActionId ? Object.values(actions).flat().find(({ id }) => id === mountActionId) : undefined
  const mountRun = useRef({ deniedRefIds, handleAction, mountAction, mountActionId, resourcesRefs, widget })
  mountRun.current = { deniedRefIds, handleAction, mountAction, mountActionId, resourcesRefs, widget }
  const mounted = useRef(false)
  useEffect(() => {
    const { deniedRefIds: denied, handleAction: run, mountAction: toRun, mountActionId: id, resourcesRefs: refs, widget: owner } = mountRun.current
    if (!id || mounted.current) { return }
    mounted.current = true
    if (!toRun || !mayRunOnMount(toRun, refs)) {
      console.error(`Button: the mount action "${id}" was not run: it is missing, has no resolvable ref, is not a read (GET), or would ask for a confirmation. A write never runs on mount.`)
      return
    }
    run(toRun, refs, undefined, owner, undefined, denied).catch((error: unknown) => {
      console.error('Error in the button mount action:', error)
    })
  }, [])

  const drawsDangerOf = () => Boolean(danger) && intent !== 'dismiss' && intent !== 'agentiko'

  const onClick = async (stepUpAcr?: string) => {
    if (!action) {
      notification.error({
        description: t('app.widgets.form.no-action', { id: clickActionId }),
        message: t('app.common.actions.error-title'),
      })

      return
    }

    // The dialog an action opens goes danger when the button that opened it is: a dismiss or agentiko
    // button never draws danger (`roleProps`), so it opens a plain one.
    await handleAction(action, resourcesRefs, undefined, widget, undefined, deniedRefIds, undefined, undefined, undefined, drawsDangerOf(), undefined, stepUpAcr)
  }

  // A click that was waiting on a step-up reopens its dialog once the person is verified.
  useResumeStepUp(widget, ({ actionId }, acr) => (actionId === action?.id ? onClick(acr) : undefined))

  const handleClick = (event: React.MouseEvent<HTMLElement, MouseEvent>) => {
    event.stopPropagation()

    onClick().catch((error) => {
      console.error('Error in button click handler:', error)
    })
  }

  // WCAG: icon-only buttons (icon set, no visible label) need an accessible name.
  // Derive it from: 1) explicit ariaLabel field, 2) the matched action id.
  // Buttons with a visible label already have an accessible name via their text content.
  const isIconOnly = Boolean(icon) && !label
  const computedAriaLabel = isIconOnly ? (ariaLabel ?? action?.id) : undefined

  // C26: a dismiss button is the neutral default outline whatever else the CR says — never primary.
  // A4: an agent entry point ("Ask Agentiko →") is filled with the Agentiko gradient under a white
  // label and carries the Agentiko mark — the same object everywhere, so `type` (but `default`, below), `color`,
  // `variant`, `danger`, `ghost` and `icon` are ignored. Unlicensed (licence.ts) it is outlined and
  // neutral with a lock, and still live: its `?ask=` link opens the rail on the licence panel.
  const isAgentiko = intent === 'agentiko'
  const isLocked = isAgentiko && !licensed
  // A starter question beside the page's one primary action (the dashboard's "Which blueprint do I need?"): `type: default` is the one
  // thing the intent reads from the CR, and draws the Agentiko button as the SECONDARY, outlined and neutral, with the mark, locked
  // exactly as the filled one is. Any other `type` is still ignored.
  const isPrompt = isAgentiko && type === 'default'
  // Licensed but the probe answered that it cannot be driven: disabled, with the reason a keyboard can reach (below).
  const isUnreachable = isAgentiko && licensed && unreachable
  // Licensed and reachable, but the tenant's LLM credit is suspended: drawn locked the same way, with the credit notice's words as its reason.
  const isCreditLocked = isAgentiko && licensed && !unreachable && creditNote !== undefined
  const roleProps = () => {
    if (intent === 'dismiss') { return { ...dismissButtonProps, danger: false, type: 'default' as const } }
    if (isLocked) { return { danger: false, type: 'default' as const } }
    if (isAgentiko && isPrompt) { return { danger: false, type: 'default' as const } }
    if (isAgentiko) { return { className: styles.agentiko, danger: false, type: 'primary' as const } }
    return { color, danger, type: type || 'primary', variant }
  }

  const iconNode = () => {
    if (isLocked) { return <LockIcon size={14} /> }
    if (isAgentiko) { return <AgentikoMark size={16} /> }
    if (!icon) { return undefined }
    return <FontAwesomeIcon icon={icon as IconProp} style={iconColor ? { color: getColorCode(iconColor) } : undefined} />
  }

  if (drafts && draftCount === 0) { return null }
  // A button that has no label and no icon but a mount action draws nothing: it exists to run the action.
  if (mountActionId && !label && !icon) { return null }

  // A note on the button (`tooltip`), above all the reason a disabled one cannot be used. antd draws
  // a disabled button with pointer events off, so it gets no hover and no focus of its own: the note
  // rides on a wrapper, which is a tab stop only while the button is disabled (an enabled button is
  // one already), and antd names the note as the wrapper's description while it shows. The note opens on
  // focus as well as on hover (antd's Tooltip opens on hover alone by default), or a keyboard never sees it.
  let note = (disabled && disabledReason) || tooltip
  // The locked entry point says why it is locked (canvas A1 6b): not enabled on this platform. It stays live: its click opens the rail on the licence panel.
  if (isLocked && !note) { note = t('app.agentiko.availability.not-enabled') }
  if (isCreditLocked) { note = creditNote }
  if (isUnreachable) { note = t('app.agentiko.availability.unavailable-now') }
  // In the header's "…" menu a note on a locked entry is text under its label (nothing can be hovered on a phone), and the entry is described by it.
  const menuNote = inMenu && note && (disabled || isUnreachable || isCreditLocked) ? note : undefined

  const role: ReturnType<typeof roleProps> & { className?: string } = roleProps()
  const button = (
    <AntdButton
      aria-hidden={menuNote ? true : undefined}
      aria-label={computedAriaLabel}
      block={block}
      {...role}
      className={[styles.fit, role.className].filter(Boolean).join(' ')}
      disabled={disabled || isUnreachable || isCreditLocked}
      ghost={isAgentiko ? false : ghost}
      icon={iconNode()}
      key={uid}
      loading={isActionLoading}
      onClick={(event) => handleClick(event)}
      shape={shape || 'default'}
      size={size || 'middle'}
      tabIndex={menuNote ? -1 : undefined}
    >
      {drafts ? previewSentence({ catalogKey: drafts.catalogKey, locale, sentence: drafts.label, values: { count: draftCount } }) ?? label : label}
    </AntdButton>
  )

  const shown = isAgentiko ? <AgentikoBrandScope>{button}</AgentikoBrandScope> : button

  if (menuNote) {
    // The entry itself is the wrapper: it takes the focus (the arrows of the menu reach it), says aria-disabled and is described by its reason;
    // the button inside is only the drawing, out of the tab order and of the reading (Enter, Space and a click do nothing on it).
    return (
      <span aria-describedby={reasonId} aria-disabled='true' aria-label={label} className={styles.menuEntry} data-menu-locked='' role='button' tabIndex={-1}>
        {shown}
        <span className={`${reasonStyles.menuReason} ${styles.menuEntryReason}`} id={reasonId}>{menuNote}</span>
      </span>
    )
  }

  if (note) {
    return (
      <Tooltip title={note} trigger={['hover', 'focus']}>
        <span className={styles.noted} tabIndex={disabled || isUnreachable || isCreditLocked ? 0 : undefined}>{shown}</span>
      </Tooltip>
    )
  }

  return <div className={styles.holder}>{shown}</div>
}

export default Button
