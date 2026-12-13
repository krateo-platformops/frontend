import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { MenuProps } from 'antd'
import { App, Badge, Menu, Popover, Typography } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { useThemeMode } from '../../context/ThemeModeContext'
import { isSupportedLocale, setLocale, useLocale, useTranslation } from '../../i18n'
import { LANGUAGE_NAMES, LANGUAGE_ORDER } from '../../i18n/languageNames'
import { usePersonalLocale } from '../../i18n/usePersonalLocale'
import type { AuthResponseType } from '../../pages/Login/Login.types'
import { displayGroups } from '../../utils/displayGroups'
import { initialsOf } from '../../utils/initialsOf'
import { signOut } from '../../utils/logout'
import { useNotifications } from '../Notifications/NotificationsContext'
import UserAvatar from '../UserAvatar'

import styles from './UserMenu.module.css'

interface Props {
  /** R1: below `sm` the header has no room for the bell and the theme toggle, so they move in here
   * (HeaderChrome sets this). Same actions, same names, as the header buttons they stand in for. */
  withPageUtilities?: boolean
}

const UserMenu = ({ withPageUtilities = false }: Props) => {
  const { t } = useTranslation()
  const { refetch } = useConfigContext()
  const { mode, toggle } = useThemeMode()
  const { notifications, setOpen: setNotificationsOpen } = useNotifications()
  // Controlled so the trigger can announce its state via aria-expanded. antd's Popover is
  // uncontrolled by default, which leaves a screen reader no way to know the menu is open.
  const [open, setOpen] = useState(false)
  // The language in force, and whether this person has a store to keep a choice in. `available` is the
  // dashboard's own answer to the same read (no per-person ConfigMap or Role: disabled, never hidden).
  const locale = useLocale()
  const { available: languageAvailable, save: saveLocale } = usePersonalLocale()
  const { message } = App.useApp()

  const userData = JSON.parse(localStorage.getItem('K_user') || '{}') as AuthResponseType
  const { avatarURL, displayName, username } = userData.user || {}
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
  const groups = displayGroups(userData.groups).join(' · ')

  // Shared with /logout and the session-expired prompt (src/utils/logout.ts signOut): wipes the
  // client session and ends the identity provider's session. config.json is refetched after the
  // wipe so the post-redirect bootstrap starts clean.
  const onLogout = () => signOut('/login', async () => { await refetch() })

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
      {
        icon: <FontAwesomeIcon icon={['fas', 'circle-half-stroke'] as IconProp} />,
        key: 'theme',
        label: mode === 'dark' ? t('app.shell.user-menu.switch-to-light') : t('app.shell.user-menu.switch-to-dark'),
        onClick: toggle,
      },
    ]
    : []

  // The new language applies only AFTER the write to the person's own ConfigMap has landed. If it
  // fails the check stays where it was and the person is told it was not saved: the portal never
  // shows a language it could not keep. No reload: setLocale re-renders what depends on it in place.
  const chooseLanguage = async (key: string) => {
    if (!isSupportedLocale(key) || key === locale) { return }
    try {
      await saveLocale(key)
      await setLocale(key)
    } catch (error) {
      console.error('language: not saved', error)
      void message.error(t('app.shell.user-menu.language-not-saved'))
    }
  }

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

  const items: MenuProps['items'] = [
    ...pageUtilities,
    languageItem,
    { key: 'language-divider', type: 'divider' },
    {
      key: '1',
      label: <Link to='/profile'>{t('app.shell.user-menu.profile')}</Link>,
    },
    {
      key: '2',
      label: <Link to=''>{t('app.shell.user-menu.logout')}</Link>,
      onClick: () => { void onLogout() },
    },
  ]

  return (
    <Popover
      arrow={false}
      className={styles.popover}
      content={
        <section className={styles.panel}>
          <div className={styles.userData}>
            {/* UserAvatar draws the initials as a plain span: they take the avatar's own ink (`colorTextLightSolid`,
                which the theme sets for its fill). Typography.Text painted them `colorText`, 2.97:1 on the light
                fill and 2.99:1 on the dark one. */}
            <UserAvatar name={fullName} size={80} src={avatarURL} />

            <div className={styles.details}>
              <Typography.Text className={styles.fullname}>{fullName}</Typography.Text>
              {groups && <Typography.Text className={styles.role}>{groups}</Typography.Text>}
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
        </section>
      }
      onOpenChange={setOpen}
      open={open}
      placement='topLeft'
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
        className={styles.trigger}
        type='button'
      >
        <UserAvatar name={fullName} src={avatarURL} />
      </button>
    </Popover>
  )
}

export default UserMenu
