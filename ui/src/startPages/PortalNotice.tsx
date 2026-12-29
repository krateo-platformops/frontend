import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Result } from 'antd'
import type { ReactNode } from 'react'

import errorStyles from '../components/ErrorState/ErrorState.module.css'
import { IconTile } from '../components/IconTile'
import type { Locale } from '../i18n'

import styles from './PortalNotice.module.css'

/**
 * A whole page with one message of the portal's own, drawn as a sign-in outcome is (pages/Auth/SignInResult): the icon tile, the title, one
 * sentence, the actions and, below them, what a caller adds. It needs no settings, no router and no signed-in person.
 */
export const PortalNotice = ({ actions, footer, icon, language, text, title }: {
  actions: ReactNode
  footer?: ReactNode
  /** A Font Awesome solid icon the program carries (the registered `fas` set). */
  icon: string
  language: Locale
  text: string
  title: string
}) => (
  <div className={styles.page} data-testid='portal-notice' lang={language} role='alert'>
    <Result
      extra={<><div className={errorStyles.actions}>{actions}</div>{footer}</>}
      icon={<IconTile color='warning' icon={['fas', icon] as IconProp} size='large' />}
      subTitle={text}
      title={title}
    />
  </div>
)

/** The look of a filled button while nobody's colours are known: the ink of the page, black on light and white on dark. */
export const plainButton = styles.plain
