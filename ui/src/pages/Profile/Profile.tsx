import { Button, Card, Col, Descriptions, Row, Segmented, Space, Tag, Typography } from 'antd'
import { useEffect, useState } from 'react'

import ScreenHeader from '../../components/ScreenHeader/ScreenHeader'
import UserAvatar from '../../components/UserAvatar'
import { useAccountActions } from '../../components/UserMenu/useAccountActions'
import { usePageScopeReporter } from '../../context/PageScopeContext'
import { useThemeMode } from '../../context/ThemeModeContext'
import { isSupportedLocale, useTranslation } from '../../i18n'
import { LANGUAGE_NAMES, LANGUAGE_ORDER } from '../../i18n/languageNames'
import { displayGroups } from '../../utils/displayGroups'

import styles from './Profile.module.css'

type UserData = {
  user: {
    avatarURL: string
    displayName: string
    username: string
    email: string
  }
  groups: string[]
} | undefined

const Profile = () => {
  const { t } = useTranslation()
  const { mode, modeLocked, setMode } = useThemeMode()
  const { chooseLanguage, languageAvailable, locale, onSignOut, signingOut } = useAccountActions()
  // The header's scope (namespace / project) changes nothing on this page. A route cannot carry the root widget's
  // `krateo.io/scope-ignored`, so the page says the same thing itself, and takes it back when it goes.
  const reportScope = usePageScopeReporter()
  useEffect(() => {
    reportScope?.(true)

    return () => reportScope?.(false)
  }, [reportScope])
  const lsUserData = localStorage.getItem('K_user')
  const [userData, setUserData] = useState<UserData>(undefined)

  useEffect(() => {
    if (!lsUserData) {
      window.location.replace('/login')
    } else {
      setUserData(JSON.parse(lsUserData) as UserData)
    }
  }, [lsUserData])

  const groups = displayGroups(userData?.groups)
  const email = userData?.user.email

  // Content-only: the shell chrome comes from the Shell layout route (Profile is one of its child
  // routes). Not a nav-declared page, so no PageHeader CR carries its title (P25): the in-app twin
  // of it, ScreenHeader, does, and the page opens on its h1 like every other.
  return (
    <>
      <ScreenHeader title={t('app.auth.profile.title')} />
      <Card className={styles.card}>
        <Row>
          <Col className={styles.avatar} md={6} sm={24}>
            <UserAvatar decorative name={userData?.user.displayName || userData?.user.username || ''} size={96} src={userData?.user.avatarURL} />
          </Col>
          <Col md={18} sm={24}>
            <Space direction='vertical' size='large'>
              <div>
                <Typography.Text className={styles.fullname}>{userData?.user.displayName}</Typography.Text>
                {/* No address, no link: an empty <a> has no name for a screen reader. */}
                {email && <a className={styles.email} href={`mailto:${email}`}>{email}</a>}
              </div>

              <Descriptions column={1}>
                <Descriptions.Item label={t('app.auth.profile.username')}>
                  {userData?.user.username}
                </Descriptions.Item>
                {groups.length > 0 && (
                  <Descriptions.Item label={t('app.auth.profile.groups')}>
                    <ul className={styles.pills}>
                      {groups.map((group) => <li key={group}><Tag>{group}</Tag></li>)}
                    </ul>
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Space>
          </Col>
        </Row>
      </Card>
      <Card className={styles.card} title={t('app.auth.profile.preferences')}>
        <Descriptions column={1} layout='vertical'>
          <Descriptions.Item label={t('app.shell.user-menu.language')}>
            <Space direction='vertical' size='small'>
              <Segmented
                aria-label={t('app.shell.user-menu.language')}
                disabled={!languageAvailable}
                onChange={(value) => { if (isSupportedLocale(String(value))) { void chooseLanguage(String(value)) } }}
                options={LANGUAGE_ORDER.map((code) => ({ label: LANGUAGE_NAMES[code], value: code }))}
                value={locale}
              />
              <Typography.Text className={styles.hint} type='secondary'>
                {languageAvailable ? t('app.auth.profile.language.note') : t('app.shell.user-menu.language-unavailable')}
              </Typography.Text>
            </Space>
          </Descriptions.Item>
          {modeLocked ? null : (
            <Descriptions.Item label={t('app.auth.profile.theme')}>
              <Space direction='vertical' size='small'>
                <Segmented
                  aria-label={t('app.auth.profile.theme')}
                  onChange={(value) => { setMode(value === 'dark' ? 'dark' : 'light') }}
                  options={[{ label: t('app.auth.profile.theme.light'), value: 'light' }, { label: t('app.auth.profile.theme.dark'), value: 'dark' }]}
                  value={mode}
                />
                <Typography.Text className={styles.hint} type='secondary'>{t('app.auth.profile.theme.note')}</Typography.Text>
              </Space>
            </Descriptions.Item>
          )}
        </Descriptions>
        <Button className={styles.signOut} disabled={signingOut} loading={signingOut} onClick={() => { void onSignOut() }}>{signingOut ? t('app.auth.logout.in-progress') : t('app.shell.user-menu.sign-out')}</Button>
      </Card>
    </>
  )
}

export default Profile
