import { Button, Result } from 'antd'
import { Fragment, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useTranslation } from '../../i18n'
import { browserPreferences, localeFromBrowser } from '../../i18n/browserLocale'
import { getLocale, setLocale } from '../../i18n/locale'
import { useLocaleBootState } from '../../i18n/LocaleBoot'
import { getUserInfo } from '../../utils/getUserInfo'
import { buildSupportDetails } from '../../utils/supportDetails'
import { IconTile } from '../IconTile'

import CopyDetailsButton from './CopyDetailsButton'
import styles from './ErrorState.module.css'

/**
 * THE APP'S OWN FRAME REFUSED (403 on the INIT layout): the person is signed in, and the portal answered "not for you" before it could draw
 * anything, so there is no sidebar, no header and no page to leave by. This page is all they see, so it carries the way out: Sign out
 * (the same `/logout` as the menu-failure page) and the details an administrator needs, one line, copied as it is. It names who is signed
 * in (known from the session, no read), so a person in the wrong account notices. A 403 says "not allowed", not why, so it says
 * "account", never "group". No server text is shown.
 *
 * Only the frame gets this page. A widget or a page that answers 403 keeps its own state (WidgetForbidden, ForbiddenPage).
 *
 * The language is the person's, as read at sign-in. When that read failed (nothing is known about them), the browser's language is used,
 * as the pages outside the shell do (i18n/browserLocale).
 */
export const FrameForbidden = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { displayName, username } = getUserInfo()
  const name = displayName?.trim() || username?.trim() || ''
  const boot = useLocaleBootState()
  const readFailed = boot.status === 'ready' && boot.read === null
  useEffect(() => {
    if (!readFailed) { return }
    const browser = localeFromBrowser(browserPreferences())
    if (browser !== getLocale()) { void setLocale(browser) }
  }, [readFailed])
  // Built when the page is shown, so the time in it is when the person met it.
  const details = useMemo(() => buildSupportDetails({ extra: ['HTTP 403'], path: pathname }), [pathname])
  return (
    <div className={styles.page} data-testid='frame-forbidden'>
      <Result
        extra={(
          <div className={styles.actions}>
            <CopyDetailsButton text={details} type='primary' />
            <Button onClick={() => { void navigate('/logout') }}>{t('app.shell.navigation-unavailable.sign-out')}</Button>
          </div>
        )}
        icon={<IconTile color='info' icon={['fas', 'lock']} size='large' />}
        subTitle={name ? t('app.shell.frame-forbidden.body', { name }) : t('app.shell.frame-forbidden.body-unnamed')}
        title={t('app.shell.frame-forbidden.title')}
      >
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

export default FrameForbidden
