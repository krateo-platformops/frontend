import { SearchOutlined } from '@ant-design/icons'
import { Button, Result, Typography } from 'antd'
import { useLocation, useNavigate } from 'react-router'

import ForbiddenPage from '../../components/ErrorState/ForbiddenPage'
import { useRoutesContext } from '../../context/RoutesContext'
import { deniedRouteAt } from '../../context/routePath'
import { useTranslation } from '../../i18n'
import { carryScopeParams } from '../../utils/navigation'

import styles from './Page404.module.css'

/**
 * The last piece of the address worth searching for: `/compositions/shop/old-name` gives `old-name`.
 * Percent-escapes are read back, and a segment that is not valid escaping is used as it is.
 */
export const lastPathSegment = (pathname: string): string => {
  const segment = pathname.split('/').filter(Boolean).pop() ?? ''
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * An address that opens no page. The title says what happened in a sentence (no "404"); the code and the
 * address are in the body, for a person who writes to support. Both ways forward stay inside the app:
 * Go to {first page} is a client-side navigation, not a reload, and the search opens with the last piece of
 * the address already typed.
 *
 * A page that exists but is not in this person's navigation lands here too, and says "not available to you"
 * when the route source knows the identity was refused its root (`deniedRoutes`: snowplow answered `allowed: false`,
 * never a page that could not be checked). A page nobody told us about stays "not found": nothing is claimed.
 */
const Page404 = () => {
  const { t, tRich } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // `/` opens the navigation's first page (the Menu redirects there), so the button names that page,
  // by the label the sidebar gives it: "Go to Dashboard". "Home page" is a name nothing else uses.
  const { deniedRoutes, menuRoutes } = useRoutesContext()
  const home = menuRoutes[0]?.title?.trim()
  const term = lastPathSegment(pathname)
  // A page the identity was refused is not a page that is missing: say so, and what to send to an administrator.
  if (deniedRouteAt(deniedRoutes, pathname)) { return <ForbiddenPage /> }
  return (
    <div className={styles.result}>
      <Result
        extra={(
          <div className={styles.actions}>
            <Button onClick={() => { void navigate(carryScopeParams('/')) }} type='primary'>
              {home ? t('app.auth.not-found.go-to', { page: home }) : t('app.auth.not-found.go-to-first')}
            </Button>
            {term ? (
              <Button icon={<SearchOutlined />} onClick={() => { void navigate(carryScopeParams(`/search?q=${encodeURIComponent(term)}`)) }}>
                {t('app.shell.errors.not-found.search', { term })}
              </Button>
            ) : null}
          </div>
        )}
        icon={<SearchOutlined />}
        subTitle={tRich('app.shell.errors.not-found.body', { address: <Typography.Text code>{pathname}</Typography.Text> })}
        title={t('app.shell.errors.not-found.title')}
      />
    </div>
  )
}

export default Page404
