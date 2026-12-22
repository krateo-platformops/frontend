import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Result } from 'antd'
import type { ReactNode } from 'react'

import errorStyles from '../../components/ErrorState/ErrorState.module.css'
import { IconTile } from '../../components/IconTile'

import styles from './SignInResult.module.css'

/**
 * How a sign-in outcome is drawn, once for all of them: the icon tile of the portal's own cards, twice the size, in the info tint for
 * what is only one more thing to do and in the warning tint for what did not finish; the title, one sentence, and the actions in the
 * row the other error pages use. Nothing here says what happened. The callers do, and none of them says an account is locked.
 */
export const SignInResult = ({ actions, icon, kind, subTitle, title }: {
  actions: ReactNode
  /** A Font Awesome solid icon name (the registered `fas` set). */
  icon: string
  kind: 'info' | 'warning'
  subTitle: ReactNode
  title: string
}) => (
  <div className={styles.page} data-testid='sign-in-result'>
    <Result
      extra={<div className={errorStyles.actions}>{actions}</div>}
      icon={<IconTile color={kind} icon={['fas', icon] as IconProp} size='large' />}
      subTitle={subTitle}
      title={title}
    />
  </div>
)

export default SignInResult
