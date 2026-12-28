import { Divider } from 'antd'

import { useTranslation } from '../../../i18n'
import { strategyLabel } from '../../../utils/strategyLabel'
import type { AuthModeType, FormType, LoginFormAlert, LoginFormType } from '../Login.types'
import LoginForm from '../LoginForm'
import SocialLogin from '../SocialLogin'

type AuthMethodsProps = {
  methods: AuthModeType[]
  isLoading: boolean
  onCredentialSubmit: (values: LoginFormType, kind: FormType, method: AuthModeType) => void
  /** A failed sign-in, shown inline by the form of the strategy it came from (the Login page's). */
  alert?: LoginFormAlert
  /**
   * The heading level of each credential form's title, when there are several. The Login page's own
   * title is the h1, so its forms are h2; the session-expired dialog titles itself with an h2, so its
   * forms sit one level under that.
   */
  headingLevel?: 2 | 3
  /** The account signing back in; every credential form then shows it read-only (LoginForm). */
  fixedUsername?: string
  /** What a social/OIDC button does instead of leaving the page (the session dialog signs in in a window). Called from the click. */
  onSocialSignIn?: (method: AuthModeType) => void
}

/**
 * Renders the enabled authn strategies returned by `/strategies`, exactly as the Login page
 * presents them: a credential FORM for `basic`/`ldap` (an in-place Basic-auth GET), a branded
 * REDIRECT button for social/OIDC, and an "or" divider between a credential form
 * and the methods that follow it.
 *
 * Shared by BOTH the Login page and the in-place SessionResume ("session expired") modal so the
 * two surfaces always offer the SAME set of methods. The modal previously hard-coded `basic`
 * only — an LDAP-only or social install saw a wrong form or got bounced to the full login page.
 * Consuming this component makes the modal reflect every enabled strategy and prevents the two
 * from drifting again.
 */
/*
 * By kind and name, not by reference: /strategies is refetched (on window focus, for one), and the
 * fresh list holds new objects for the same strategies. `kind` tells basic from ldap and `name` two
 * LDAPConfigs apart, as LoginForm's own form name does.
 */
const isSameStrategy = (one: AuthModeType, other: AuthModeType): boolean => one.kind === other.kind && one.name === other.name

const isCredentialKind = (kind: string): kind is FormType => kind === 'basic' || kind === 'ldap'

/** What a credential form is for, in the person's words: the strategy's own label, or the kind's plain name. */
const credentialHeading = (method: AuthModeType, t: ReturnType<typeof useTranslation>['t']): string => (
  method.kind === 'basic'
    ? t('app.auth.login-form.basic-heading')
    : strategyLabel(method.graphics) || t('app.auth.login-form.ldap-sign-in')
)

const AuthMethods = ({ alert, fixedUsername, headingLevel = 2, isLoading, methods, onCredentialSubmit, onSocialSignIn }: AuthMethodsProps) => {
  const { t } = useTranslation()
  // The first credential form takes the cursor (#652); a social method before it has no field to fill.
  const firstCredentialIndex = methods.findIndex(({ kind }) => isCredentialKind(kind))
  // With several credential forms (basic and an LDAP directory, or two directories) each one is titled
  // and an "or" sits between them; with one, the card's own title already says what it is.
  const stacked = methods.filter(({ kind }) => isCredentialKind(kind)).length > 1
  return (
    <>
      {methods.map((method, index) => {
        const { kind } = method

        if (isCredentialKind(kind)) {
          // An "or" divider sits after a credential form whenever another method follows it: the
          // next credential form (each is titled) or a social/OIDC method.
          const showDivider = index < methods.length - 1
          return (
            <div key={`login_${index}`}>
              <LoginForm
                alert={alert && isSameStrategy(alert.method, method) ? alert : undefined}
                autoFocus={index === firstCredentialIndex}
                fixedUsername={fixedUsername}
                heading={stacked ? { level: headingLevel, text: credentialHeading(method, t) } : undefined}
                isLoading={isLoading}
                method={method}
                onSubmit={(values) => { onCredentialSubmit(values, kind, method) }}
              />
              {showDivider && <Divider plain>{t('app.auth.login.or')}</Divider>}
            </div>
          )
        }

        return <SocialLogin key={`login_${index}`} method={method} onStart={onSocialSignIn} />
      })}
    </>
  )
}

export default AuthMethods
