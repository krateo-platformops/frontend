import type { InputRef } from 'antd'
import { Alert, Button, Form, Input } from 'antd'
import { useEffect, useId, useRef } from 'react'

import BusyWait from '../../../components/BusyWait'
import { useTranslation } from '../../../i18n'
import { useSecondsUntil } from '../../../utils/signInHold'
import { strategyLabel } from '../../../utils/strategyLabel'
import type { AuthModeType, LoginFormAlert, LoginFormType } from '../Login.types'

import styles from './LoginForm.module.css'

type LoginType = {
  method: AuthModeType
  onSubmit: (data: LoginFormType) => void
  isLoading: boolean
  /** A failed sign-in through THIS form, shown above its fields. */
  alert?: LoginFormAlert
  /**
   * Put the cursor in Username when the form mounts (#652). The sign-in page exists to type into
   * this field, so reaching it took a Tab — or a click — for no reason. Only the FIRST credential
   * form on the page asks for it (AuthMethods decides): with basic and LDAP stacked, two autofocus
   * requests would leave the cursor in whichever mounted last.
   */
  autoFocus?: boolean
  /**
   * What this form signs in with, drawn above it. Set only when more than one credential form is on
   * the page: two identical Username / Password pairs, one under the other, leave the person to guess
   * which account each is for.
   */
  heading?: { level: 2 | 3; text: string }
  /**
   * The account that is signing back in (the session-expired dialog): shown in Username, read-only, so the
   * password can only be for that person. Without it the field is the person's to type, as on the sign-in page.
   */
  fixedUsername?: string
}

/*
 * The form's antd `name`, which antd prefixes to every field id (`<name>_username`) and so to every
 * label's `for`. It was the literal 'basic' on every form, so with two credential strategies stacked
 * (basic and an LDAPConfig, or two LDAPConfigs) the inputs shared ids and the second form's labels
 * pointed at the first form's inputs: clicking "Password" focused the wrong field, and assistive tech
 * announced the wrong association.
 *
 * Derived from the /strategies entry, so it is unique on the page and stable across renders: `kind`
 * tells basic from ldap, and `name` — the LDAPConfig's, absent for basic — tells two LDAPConfigs
 * apart. `_` joins them because a Kubernetes object name cannot contain one, so no two entries can
 * meet on the same string.
 */
const loginFormNameOf = ({ kind, name }: AuthModeType): string => (
  name ? `login_${kind}_${name}` : `login_${kind}`
)

const LoginForm = ({ alert, autoFocus = false, fixedUsername, heading, isLoading, method, onSubmit }: LoginType) => {
  const { t } = useTranslation()
  const headingId = useId()
  const Heading = heading ? (`h${heading.level}` as const) : null
  const [form] = Form.useForm<LoginFormType>()
  const passwordRef = useRef<InputRef>(null)
  const handledAttempt = useRef<number | null>(null)
  // After a busy answer the button is "Try again", locked for the wait the service named; the reason stands under it.
  const waitId = useId()
  const busy = alert?.busy === true
  const wait = useSecondsUntil(alert?.retryAt)
  const locked = wait > 0

  /*
   * authn refused the credentials: keep the username, clear the password and put the cursor in it,
   * so the next try is one retype rather than two. Waits for the form to be enabled again — the
   * failure is recorded while the sign-in call is still pending, and a disabled input cannot take
   * focus — and handles each attempt once, so re-renders do not wipe what the person types next.
   * The same after a busy answer: the username stays, the password is never kept.
   */
  // The answer is brought into view, also where several forms make the page longer than the screen.
  const alertRef = useRef<HTMLDivElement>(null)
  const attempt = alert?.attempt
  useEffect(() => {
    if (attempt !== undefined && !isLoading) { alertRef.current?.scrollIntoView?.({ block: 'nearest' }) }
  }, [attempt, isLoading])

  useEffect(() => {
    if (!(alert?.retype || alert?.busy) || isLoading || handledAttempt.current === alert.attempt) { return }
    handledAttempt.current = alert.attempt
    form.setFieldValue('password', '')
    passwordRef.current?.focus()
  }, [alert, form, isLoading])

  return (
    <section aria-labelledby={heading ? headingId : undefined} className={styles.form}>
      {Heading && heading && <Heading className={styles.heading} id={headingId}>{heading.text}</Heading>}
      <Form
        disabled={isLoading}
        form={form}
        initialValues={fixedUsername ? { username: fixedUsername } : undefined}
        layout='vertical'
        name={loginFormNameOf(method)}
        onFinish={(values) => { if (!locked) { onSubmit(values) } }}
        requiredMark={false}
      >
        {/* Above the fields: what went wrong is read before the fields are retyped, not after the button. */}
        {alert && (
          <div ref={alertRef}>
            <Alert
              className={styles.alert}
              description={alert.text}
              message={alert.title}
              showIcon
              type={alert.warning ? 'warning' : 'error'}
            />
          </div>
        )}

        <Form.Item
          label={t('app.auth.login-form.username')}
          name='username'
          rules={[{ message: t('app.auth.login-form.username-required'), required: true }]}
        >
          {/* `username` / `current-password` let a password manager fill the pair, and let the
              browser offer to save it. The form used to set autoComplete='off', which most
              managers ignore anyway and which only made the page harder to use. */}
          <Input autoComplete='username' autoFocus={autoFocus && !fixedUsername} readOnly={!!fixedUsername} size='large' />
        </Form.Item>

        <Form.Item
          label={t('app.auth.login-form.password')}
          name='password'
          rules={[{ message: t('app.auth.login-form.password-required'), required: true }]}
        >
          <Input.Password autoComplete='current-password' autoFocus={!!fixedUsername && autoFocus} ref={passwordRef} size='large' />
        </Form.Item>

        <Form.Item>
          { method.kind === 'basic'
            ? (
              <Button aria-describedby={busy ? waitId : undefined} className={styles.button} disabled={isLoading || locked} htmlType='submit' size='large' type='primary'>
                {busy ? t('app.auth.sign-in-busy.try-again') : t('app.auth.login.title')}
              </Button>
            ) : (
              <Button
                aria-describedby={busy ? waitId : undefined}
                className={styles.button}
                disabled={isLoading || locked}
                htmlType='submit'
                size='large'
                style={
                  // A locked button is drawn as one: the method's own colours would make it look usable.
                  !locked && method.graphics?.backgroundColor && method.graphics?.textColor
                    ? { backgroundColor: method.graphics.backgroundColor, color: method.graphics.textColor }
                    : undefined
                }
              >
                {busy ? t('app.auth.sign-in-busy.try-again') : strategyLabel(method.graphics) || t('app.auth.login-form.ldap-sign-in')}
              </Button>
            )
          }
          {busy && <BusyWait id={waitId} seconds={wait} />}
        </Form.Item>
      </Form>
    </section>
  )
}

export default LoginForm
