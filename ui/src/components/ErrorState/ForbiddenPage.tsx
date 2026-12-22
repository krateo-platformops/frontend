import { Button, Result } from 'antd'
import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { deniedRouteAt, homeRoute } from '../../context/routePath'
import { useRoutesContext } from '../../context/RoutesContext'
import { useTranslation } from '../../i18n'
import { getUserInfo } from '../../utils/getUserInfo'
import { carryScopeParams } from '../../utils/navigation'
import { buildSupportDetails } from '../../utils/supportDetails'

import { IconTile } from '../IconTile'

import CopyDetailsButton from './CopyDetailsButton'
import styles from './ErrorState.module.css'

/**
 * A page the person's account may not read: the page exists (it has a route) and its read answered 403. One plain
 * sentence says whose account and which page, and nothing the server said is shown as the message. What an
 * administrator needs to grant access (the address, the identity, the time, the build) is one line the person
 * copies and sends. Go to {first page} stays inside the app.
 */
export const ForbiddenPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { deniedRoutes, landing, menuRoutes } = useRoutesContext()
  const title = (menuRoutes.find((route) => route.path === pathname) ?? deniedRouteAt(deniedRoutes, pathname))?.title?.trim()
  const { username } = getUserInfo()
  const home = homeRoute(menuRoutes, deniedRoutes, landing)?.title?.trim()
  // Built when the page is shown, so the time in it is when the person met the error.
  const details = useMemo(() => buildSupportDetails({ path: pathname }), [pathname])
  return (
    <div className={styles.page} data-testid='forbidden-page'>
      <Result
        extra={(
          <div className={styles.actions}>
            <CopyDetailsButton text={details} type='primary' />
            <Button onClick={() => { void navigate(carryScopeParams('/')) }}>
              {home ? t('app.auth.not-found.go-to', { page: home }) : t('app.auth.not-found.go-to-first')}
            </Button>
          </div>
        )}
        icon={<IconTile color='info' icon={['fas', 'lock']} size='large' />}
        subTitle={title
          ? t('app.shell.errors.forbidden.body', { page: title, user: username ?? '' })
          : t('app.shell.errors.forbidden.body-untitled', { user: username ?? '' })}
        title={t('app.shell.errors.forbidden.title')}
      >
        <div className={styles.details}>{details}</div>
      </Result>
    </div>
  )
}

export default ForbiddenPage
