import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import type { MenuProps } from 'antd'
import { Badge, Button, Divider, Menu, Popover, Tag, Typography } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router'

import { useThemeMode } from '../../context/ThemeModeContext'
import { useTranslation } from '../../i18n'
import { LANGUAGE_NAMES, LANGUAGE_ORDER } from '../../i18n/languageNames'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import type { AuthResponseType } from '../../pages/Login/Login.types'
import { displayGroups } from '../../utils/displayGroups'
import { initialsOf } from '../../utils/initialsOf'
import { useNotifications } from '../Notifications/NotificationsContext'
import UserAvatar from '../UserAvatar'

import { useAccountActions } from './useAccountActions'
import styles from './UserMenu.module.css'

interface Props {
  /** `sider`: the trigger is the whole user block at the bottom of the sidebar (avatar, name, what it opens),
   * a real button, and the menu opens from it. Default `avatar`: the avatar alone, in the header. */
  variant?: 'avatar' | 'sider'
  /** R1: below `sm` the header has no room for the bell and the theme toggle, so they move in here
   * (HeaderChrome sets this). Same actions, same names, as the header buttons they stand in for. */
  withPageUtilities?: boolean
}

const UserMenu = ({ variant = 'avatar', withPageUtilities = false }: Props) => {
  const { t } = useTranslation()
  const { mode, modeLocked, toggle } = useThemeMode()
  const { notifications, setOpen: setNotificationsOpen } = useNotifications()
  // Controlled so the trigger can announce its state via aria-expanded. antd's Popover is
  // uncontrolled by default, which leaves a screen reader no way to know the menu is open.
  const [open, setOpen] = useState(false)
  // The language in force, and whether this person has a store to keep a choice in. `available` is the
  // dashboard's own answer to the same read (no per-person ConfigMap or Role: disabled, never hidden).
  const { chooseLanguage, languageAvailable, locale, onSignOut, signingOut } = useAccountActions()

  const userData = JSON.parse(localStorage.getItem('K_user') || '{}') as AuthResponseType
  const { avatarURL, displayName, email, username } = (userData.user || {}) as { avatarURL?: string; displayName?: string; email?: string; username?: string }
  // `avatarURL || undefined` at each Avatar: a user without a photo can arrive as `avatarURL: ""`
  // (authn's basic user type has no omitempty on it), and antd takes any string as an image
  // source, rendering an empty <img> instead of the initials.

  const fullName = (displayName !== '' ? displayName : username) || ''

  // WCAG 2.5.3: the button draws the person's initials, so its accessible name starts with them and then says
  // what the button is, instead of a name that contains none of the visible text (axe label-content-name-mismatch).
  // A person with a photo draws no text, and the name is just what the button is.
  const triggerName = [avatarURL ? '' : initialsOf(fullName), t('app.shell.user-menu.account-menu')].filter(Boolean).join(' ')

  // The authenticated identity's real access groups (from the K_user login payload). There is
  // no separate "role" field, so surface the actual groups instead of a fabricated label.
  const groups = displayGroups(userData.groups)

  // The bell's warning dot travels with it (Notifications.tsx NotificationsBell).
  const hasWarning = (notifications ?? []).some(ev => ev.type === 'Warning')
  const pageUtilities: MenuProps['items'] = withPageUtilities
    ? [
      {
        icon: <FontAwesomeIcon icon={['fas', 'bell'] as IconProp} />,
        key: 'notifications',
        label: hasWarning ? <Badge dot offset={[6, 0]} status='warning'>{t('app.shell.user-menu.notifications')}</Badge> : t('app.shell.user-menu.notifications'),
        onClick: () => { setOpen(false); setNotificationsOpen(true) },
      },
    ]
    : []

  // Each language in its own language, never translated. `selectedKeys` (below) puts the check on the
  // one in force. Without the per-person store the item is DISABLED, never hidden, and says why in
  // visible text under the label (a disabled item takes no pointer events, so a tooltip would never
  // open and a touch screen has none): the value shown is the language in force, the Platform's default.
  const languageItem: NonNullable<MenuProps['items']>[number] = {
    children: LANGUAGE_ORDER.map((code) => ({
      key: code,
      label: (
        <span className={styles.languageChoice}>
          <span>{LANGUAGE_NAMES[code]}</span>
          {code === locale ? <FontAwesomeIcon className={styles.languageCheck} icon={['fas', 'check'] as IconProp} /> : null}
        </span>
      ),
      onClick: () => { void chooseLanguage(code) },
    })),
    disabled: !languageAvailable,
    icon: <FontAwesomeIcon icon={['fas', 'globe'] as IconProp} />,
    key: 'language',
    label: (
      <span className={styles.languageLabel}>
        <span className={styles.languageRow}>
          <span>{t('app.shell.user-menu.language')}</span>
          <span className={styles.languageValue}>{LANGUAGE_NAMES[locale]}</span>
        </span>
        {languageAvailable ? null : <span className={styles.languageReason}>{t('app.shell.user-menu.language-unavailable')}</span>}
      </span>
    ),
  }

  // Identity, then what a person sets for themselves, then the one way out (below, apart from the list).
  const themeItem: NonNullable<MenuProps['items']>[number] = {
    icon: <FontAwesomeIcon icon={['fas', 'circle-half-stroke'] as IconProp} />,
    key: 'theme',
    label: mode === 'dark' ? t('app.shell.user-menu.switch-to-light') : t('app.shell.user-menu.switch-to-dark'),
    onClick: toggle,
  }
  const items: MenuProps['items'] = [
    ...pageUtilities,
    { icon: <FontAwesomeIcon icon={['fas', 'user'] as IconProp} />, key: 'profile', label: <Link to='/profile'>{t('app.shell.user-menu.profile')}</Link> },
    languageItem,
    // A saved Theme that fixes the mode makes this row do nothing: it is not listed.
    ...(modeLocked ? [] : [themeItem]),
  ]

  return (
    <Popover
      // Shifted back into the window, not flipped to the other side of the button (a flip of a menu this wide runs off the other edge on a phone).
      align={{ overflow: { adjustY: true, shiftX: true } }}
      arrow={false}
      className={styles.popover}
      content={
        <section className={styles.panel}>
          <div className={styles.userData}>
            {/* UserAvatar draws the initials as a plain span: they take the avatar's own ink (`colorTextLightSolid`,
                which the theme sets for its fill). Typography.Text painted them `colorText`, 2.97:1 on the light
                fill and 2.99:1 on the dark one. */}
            <UserAvatar decorative name={fullName} size={80} src={avatarURL} />

            <div className={styles.details}>
              <Typography.Text className={styles.fullname}>{fullName}</Typography.Text>
              {email ? <Typography.Text className={styles.email}>{email}</Typography.Text> : null}
              {groups.length > 0 && (
                <ul aria-label={t('app.auth.profile.groups')} className={styles.pills}>
                  {groups.map((group) => <li key={group}><Tag className={styles.pill}>{group}</Tag></li>)}
                </ul>
              )}
            </div>
          </div>

          <Menu
            className={styles.menu}
            items={items}
            // Below `sm` a flyout has no room (about 140px beside the panel): the languages open
            // inside the panel instead. `withPageUtilities` is that same breakpoint, from the header.
            mode={withPageUtilities ? 'inline' : 'vertical'}
            selectable={false}
            selectedKeys={[locale]}
          />
          <Divider className={styles.divider} />
          <Button block className={styles.signOut} disabled={signingOut} loading={signingOut} onClick={() => { void onSignOut() }}>{signingOut ? t('app.auth.logout.in-progress') : t('app.shell.user-menu.sign-out')}</Button>
          {/* The build moved here from the sidebar footer: where support asks for it. */}
          <Typography.Text className={styles.build}>{t('app.shell.sider-footer.build', { build: __APP_BUILD__, version: __APP_VERSION__ })}</Typography.Text>
        </section>
      }
      onOpenChange={setOpen}
      open={open}
      // The header's button opens it downward with its right edges level (the button is at the right of the header); the sider's, at the
      // bottom of the drawer, opens upward. Either way antd shifts it back inside the window when there is no room on a side.
      placement={variant === 'sider' ? 'topLeft' : 'bottomRight'}
      trigger='click'
    >
      {/*
        * antd's Popover binds only `onClick` to its child — it adds NO keyboard affordance unless
        * that child is already focusable. `Avatar` renders a <span>, so the whole account menu
        * (profile, logout) was unreachable without a mouse, on every page. Wrapping in a real
        * <button> gives it focus, a role, Enter/Space activation and the global :focus-visible ring
        * for free; `aria-haspopup`/`aria-expanded` announce what it does and its current state.
        */}
      <button
        aria-expanded={open}
        aria-haspopup='menu'
        aria-label={triggerName}
        className={variant === 'sider' ? styles.siderTrigger : styles.trigger}
        type='button'
      >
        <UserAvatar decorative name={fullName} size={variant === 'sider' ? 30 : undefined} src={avatarURL} />
        {variant === 'sider'
          ? (
            <>
              <span className={styles.siderText}>
                <span className={styles.siderName}>{fullName}</span>
                <span className={styles.siderHint}>{t('app.shell.user-menu.account-menu')}</span>
              </span>
              <FontAwesomeIcon aria-hidden className={styles.siderChevron} icon={['fas', 'chevron-up'] as IconProp} />
            </>
          )
          : null}
      </button>
    </Popover>
  )
}

export default UserMenu
