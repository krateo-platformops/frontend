import { Button } from 'antd'
import type { MouseEvent } from 'react'
import type { To } from 'react-router'
import { Link, useHref, useNavigate } from 'react-router'

import { useTranslation } from '../../../i18n'

type StartSignInAgainProps = {
  /*
   * What else starting over takes on the page that renders this. The callback page needs nothing:
   * its link leaves for /login, which mounts a fresh sign-in. The login page IS /login, so following
   * the link mounts nothing new, and the failed attempt it shows has to be cleared here.
   */
  onClick?: () => void
  /** The action as a primary button, as the sign-in outcome pages draw it, instead of a link. */
  button?: boolean
  /** Where the sign-in starts over. Defaults to the login page. */
  to?: To
}

/**
 * The "Start the sign-in again" action, for a sign-in attempt that did not finish and that the
 * person can retry themselves. One component so the callback page (Auth.tsx, on every `restart`)
 * and the login page (Login.tsx, when its sign-in call got no answer) offer the same action in the
 * same words.
 */
const StartSignInAgain = ({ button = false, onClick, to = '/login' }: StartSignInAgainProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const href = useHref(to)
  // Still an anchor (the role stays a link, and it opens where a link does); drawn as the primary button of the outcome pages.
  if (button) {
    const follow = (event: MouseEvent) => {
      event.preventDefault()
      onClick?.()
      void navigate(to)
    }
    return <Button href={href} onClick={follow} type='primary'>{t('app.auth.login.start-again')}</Button>
  }
  return <Link onClick={onClick} to={to}>{t('app.auth.login.start-again')}</Link>
}

export default StartSignInAgain
