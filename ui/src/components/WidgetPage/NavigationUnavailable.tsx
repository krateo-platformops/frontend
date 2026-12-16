import { Button, Result, Typography } from 'antd'
import { Link, useLocation } from 'react-router'

import { type AppMessageKey, useTranslation } from '../../i18n'
import { buildSupportDetails } from '../../utils/supportDetails'
import CopyDetailsButton from '../ErrorState/CopyDetailsButton'

import styles from './NavigationUnavailable.module.css'
import type { RouteSourceFailure } from './routeSource'

/**
 * The PAGE-level state for a navigation that could not load (approved mockup "When the sidebar menu
 * cannot load", S2–S6). A signed-in page opens only through the menu's routes, so when the menu's read
 * fails this replaces the loading skeleton that never ended. One state per kind of failure, in the
 * same terms as the widget states (WidgetStates):
 *
 *   dependency (424, or 404 before snowplow 1.12.55)  info, snowplow's own words, "Check again"
 *   forbidden (403)                                    info, who can fix it, NO button: asking again changes nothing
 *   timeout (503/504, a deadline)                      calm "still waiting", Retry
 *   error (anything else, or the server unreachable)   error tone, the server's detail, Retry
 *
 * No automatic retry: a person decides. While a retry runs the message stays and only the button shows
 * progress. Profile and Sign out are static routes that never depended on the menu, so every state
 * offers them as the way out.
 */
const COPY: Record<RouteSourceFailure['kind'], { title: AppMessageKey; body: AppMessageKey; action?: AppMessageKey; busy?: AppMessageKey; status: 'info' | 'error' }> = {
  dependency: {
    action: 'app.shell.navigation-unavailable.dependency.action',
    body: 'app.shell.navigation-unavailable.dependency.body',
    busy: 'app.shell.navigation-unavailable.dependency.busy',
    status: 'info',
    title: 'app.shell.navigation-unavailable.dependency.title',
  },
  error: {
    action: 'app.common.action.retry',
    body: 'app.shell.navigation-unavailable.error.body',
    busy: 'app.shell.navigation-unavailable.retrying',
    status: 'error',
    title: 'app.shell.navigation-unavailable.error.title',
  },
  forbidden: {
    body: 'app.shell.navigation-unavailable.forbidden.body',
    status: 'info',
    title: 'app.shell.navigation-unavailable.forbidden.title',
  },
  timeout: {
    action: 'app.common.action.retry',
    body: 'app.shell.navigation-unavailable.timeout.body',
    busy: 'app.shell.navigation-unavailable.retrying',
    status: 'info',
    title: 'app.shell.navigation-unavailable.timeout.title',
  },
}

export const NavigationUnavailable = ({ failure, onRetry, retrying }: { failure: RouteSourceFailure; onRetry: () => void; retrying: boolean }) => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const copy = COPY[failure.kind]
  // The timeout state says what happened in its body; the others show the server's own words.
  const detail = failure.kind === 'timeout' || failure.kind === 'forbidden' ? undefined : failure.detail
  const reference = ['menus', failure.object, failure.status ? t('app.shell.navigation-unavailable.http-status', { status: failure.status }) : undefined].filter(Boolean).join(' · ')
  return (
    <div className={styles.frame} data-testid={`navigation-unavailable-${failure.kind}`}>
      <Result
        extra={(
          <div className={styles.actions}>
            {copy.action ? (
              <Button disabled={retrying} loading={retrying} onClick={onRetry} type='primary'>
                {retrying && copy.busy ? t(copy.busy) : t(copy.action)}
              </Button>
            ) : null}
            <CopyDetailsButton text={buildSupportDetails({ extra: [reference], path: pathname })} />
            <Link to='/profile'>{t('app.shell.user-menu.profile')}</Link>
            <Link to='/logout'>{t('app.shell.navigation-unavailable.sign-out')}</Link>
          </div>
        )}
        status={copy.status}
        subTitle={t(copy.body)}
        title={t(copy.title)}
      >
        {detail ? (
          <div className={failure.kind === 'error' ? `${styles.detail} ${styles.detailError}` : styles.detail}>
            {detail}
          </div>
        ) : null}
        <Typography.Text className={styles.reference}>{reference}</Typography.Text>
      </Result>
    </div>
  )
}

export default NavigationUnavailable
