import { SearchOutlined } from '@ant-design/icons'
import { Button, Result, Typography } from 'antd'
import { useLocation, useNavigate } from 'react-router'

import { IconTile } from '../../components/IconTile'
import { homeRoute } from '../../context/routePath'
import { useRoutesContext } from '../../context/RoutesContext'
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

 * A page the identity was refused is not decided here: it stays a registered route, and the page's own read
 * answers 403, which draws ForbiddenPage. The server decides at every opening, so a person just given access is
 * never locked out by an older menu.
 */
const Page404 = () => {
  const { t, tRich } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // `/` opens the navigation's first page (the Menu redirects there), so the button names that page,
  // by the label the sidebar gives it: "Go to Dashboard". "Home page" is a name nothing else uses.
  const { deniedRoutes, landing, menuRoutes } = useRoutesContext()
  const home = homeRoute(menuRoutes, deniedRoutes, landing)?.title?.trim()
  const term = lastPathSegment(pathname)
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
        icon={<IconTile color='info' icon={['fas', 'magnifying-glass']} size='large' />}
        subTitle={tRich('app.shell.errors.not-found.body', { address: <Typography.Text code>{pathname}</Typography.Text> })}
        title={t('app.shell.errors.not-found.title')}
      />
    </div>
  )
}

export default Page404
