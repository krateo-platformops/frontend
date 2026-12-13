import { Result } from 'antd'
import { Link } from 'react-router'

import logoOnDark from '../../assets/images/logo_big.svg'
import logoOnLight from '../../assets/images/logo_black.png'
import { DEFAULT_LOGO_ALT } from '../../components/BrandFrame'
import { useRoutesContext } from '../../context/RoutesContext'
import { useThemeModeOrLight } from '../../context/ThemeModeContext'
import { useTranslation } from '../../i18n'

import styles from './Page404.module.css'

const Page404 = () => {
  const { t } = useTranslation()
  // The logo in the ink of the theme: the black mark on the light page, the white one on the dark
  // page, where the black mark was black on black (UX audit 404-1).
  const logo = useThemeModeOrLight() === 'dark' ? logoOnDark : logoOnLight
  // `/` opens the navigation's first page (the Menu redirects there), so the link names that page,
  // by the label the sidebar gives it: "Go to Dashboard". "Home page" is a name nothing else uses.
  const home = useRoutesContext().menuRoutes[0]?.title?.trim()
  return (
    <div className={styles.result}>
      <Result
        extra={<Link onClick={() => { window.location.href = '/' }} to=''>{home ? t('app.auth.not-found.go-to', { page: home }) : t('app.auth.not-found.go-to-first')}</Link>}
        icon={<img alt={DEFAULT_LOGO_ALT} className={styles.logo} src={logo} />}
        subTitle={t('app.auth.not-found.subtitle')}
        title={t('app.auth.not-found.title')}
      />
    </div>
  )
}

export default Page404
