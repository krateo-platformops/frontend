/**
 * What the session-resume surface says and offers for each 401 outcome (snowplow#1029).
 *
 * Split out from the modal so the decision that matters — whether to offer a sign-in form at all —
 * is a pure function with its own tests, rather than a conditional buried in JSX.
 */
import { t } from '../i18n'

import type { AuthFailureCause } from './authFailureCause'
import { AUTH_FAILURE_REASONS } from './authFailureCause'

export interface AuthFailurePresentation {
  /** The body copy. Says what happened and what they can do, never "please try later". */
  description: string
  /**
   * Whether to render the authentication form.
   *
   * `false` for a configuration fault, and that is the whole point of this module: the cluster
   * cannot issue the credential the resource needs, so a sign-in form would be an action that
   * cannot succeed. Offering it loops the person through re-authentication forever while the real
   * fault — a cluster setting — reaches nobody.
   */
  showAuthForm: boolean
  /** The heading. */
  title: string
}

export const authFailurePresentation = (cause: AuthFailureCause): AuthFailurePresentation => {
  switch (cause.action) {
    case 'configuration-fault':
      // Not step-up: the credential was issued for other services. Names none of them (authn: the
      // administrator reads them in snowplow's audit record).
      if (cause.reason === AUTH_FAILURE_REASONS.tokenAudienceMismatch) {
        return {
          description: t('app.auth.failure.misconfigured.description'),
          showAuthForm: false,
          title: t('app.auth.failure.misconfigured.title'),
        }
      }
      return {
        description: t('app.auth.failure.step-up-not-configured.description'),
        showAuthForm: false,
        title: t('app.auth.failure.step-up-not-configured.title'),
      }
    case 'server-fault':
      return {
        description: t('app.auth.failure.server-fault.description'),
        showAuthForm: false,
        title: t('app.auth.failure.server-fault.title'),
      }
    case 'step-up':
      return {
        description: t('app.auth.failure.step-up.description'),
        showAuthForm: true,
        title: t('app.auth.failure.step-up.title'),
      }
    default:
      // The session did not run out: the key that signed it was retired, so it was cut short.
      // Saying "expired" would point the person at a clock that is fine.
      if (cause.reason === AUTH_FAILURE_REASONS.keyNotPublished) {
        return {
          description: t('app.auth.failure.revoked.description'),
          showAuthForm: true,
          title: t('app.auth.failure.revoked.title'),
        }
      }
      // The sign-in was ended on the server: neither expired nor revoked, so it says so, and offers the sign-in form.
      if (cause.reason === AUTH_FAILURE_REASONS.sessionEnded) {
        return {
          description: t('app.auth.login-failure.session-ended'),
          showAuthForm: true,
          title: t('app.auth.failure.session-ended.title'),
        }
      }
      return {
        description: t('app.auth.failure.expired.description'),
        showAuthForm: true,
        title: t('app.auth.failure.expired.title'),
      }
  }
}
