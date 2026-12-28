import { Button, Result } from 'antd'
import { Fragment, useMemo } from 'react'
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
  /*
   * The way out never leads to the page the person is on, which was just refused: the first page offered that is not this address (the
   * landing page when it is another one). With none, no button. The button goes to THAT page's own address: `/` would open the landing
   * page, which may be this very one.
   */
  const elsewhere = homeRoute(menuRoutes.filter((route) => route.path !== pathname), deniedRoutes, landing === pathname ? undefined : landing)
  const home = elsewhere?.title?.trim()
  // Built when the page is shown, so the time in it is when the person met the error.
  const details = useMemo(() => buildSupportDetails({ path: pathname }), [pathname])
  return (
    <div className={styles.page} data-testid='forbidden-page'>
      <Result
        extra={(
          <div className={styles.actions}>
            <CopyDetailsButton text={details} type='primary' />
            {elsewhere ? (
              <Button onClick={() => { void navigate(carryScopeParams(elsewhere.path)) }}>
                {home ? t('app.auth.not-found.go-to', { page: home }) : t('app.auth.not-found.go-to-first')}
              </Button>
            ) : null}
          </div>
        )}
        icon={<IconTile color='info' icon={['fas', 'lock']} size='large' />}
        subTitle={title
          ? t('app.shell.errors.forbidden.body', { page: title, user: username ?? '' })
          : t('app.shell.errors.forbidden.body-untitled', { user: username ?? '' })}
        title={t('app.shell.errors.forbidden.title')}
      >
        {/* One line, copied as it is; drawn in its parts, so it breaks only between them and never inside a date. */}
        <div className={styles.details} data-testid='support-details'>
          {details.split(' · ').map((part, index) => (
            <Fragment key={`${index}-${part}`}>
              {index > 0 ? ' · ' : null}
              <span className={part.length > 48 ? styles.longPart : styles.part}>{part}</span>
            </Fragment>
          ))}
        </div>
      </Result>
    </div>
  )
}

export default ForbiddenPage
