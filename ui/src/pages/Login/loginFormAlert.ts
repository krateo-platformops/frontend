import { t } from '../../i18n'
import type { AppMessageKey } from '../../i18n'
import { failureTitleOf } from '../../utils/loginFailureCause'
import type { LoginFailureCause } from '../../utils/loginFailureCause'
import { strategyName } from '../../utils/strategyLabel'

import type { AuthModeType, LoginFormAlert } from './Login.types'

/*
 * What a failed sign-in says at the form that was submitted. ONE place for the sign-in page and the
 * sign-in-again window, so the same answer of authn can never read two ways on the two of them.
 */
const WRONG_CREDENTIALS: { text: AppMessageKey; title: AppMessageKey } = { text: 'app.auth.login.wrong-credentials.text', title: 'app.auth.login.wrong-credentials.title' }

type Options = {
  attempt: number
  cause: LoginFailureCause
  method: AuthModeType
  methods: AuthModeType[]
  retype?: boolean
}

export const loginFormAlertOf = ({ attempt, cause, method, methods, retype = false }: Options): LoginFormAlert => {
  /*
   * A sign-in method that cannot confirm a second factor (authn#255) names the providers that can, from /strategies: the
   * people who read it are the ones who typed a password here, and the buttons for those providers are beside the form.
   */
  const offered = cause.action === 'method-not-allowed'
    ? methods.filter((el) => el.extensions?.secondFactorAuthCodeURL).map((el) => strategyName(el.graphics))
    : []
  const text = offered.length > 0
    ? t('app.auth.method-not-allowed.with', { names: offered.join(` ${t('app.auth.method-not-allowed.or')} `) })
    : cause.text
  return {
    attempt,
    ...(cause.action === 'busy' ? { busy: true, retryAt: cause.retryAt } : {}),
    method,
    retype,
    text: retype ? t(WRONG_CREDENTIALS.text) : text,
    title: retype ? t(WRONG_CREDENTIALS.title) : failureTitleOf(cause),
    warning: !retype && (cause.action === 'busy' || cause.reason === 'SessionEnded'),
  }
}
