import { Button, Collapse, Empty, Result, Skeleton, Typography } from 'antd'
import { type ReactNode, useContext, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { RoutesContext } from '../../context/routesContextObject'
import { useStaleAnswer } from '../../context/StaleAnswerContext'
import { type AppMessageKey, useTranslation } from '../../i18n'
import { isPublicPath } from '../../public/publicPath'
import { carryScopeParams } from '../../utils/navigation'
import { buildSupportDetails } from '../../utils/supportDetails'
import { appHistorySteps } from '../../widgets/Form/cancelNavigation'
import CopyDetailsButton from '../ErrorState/CopyDetailsButton'
import errorStyles from '../ErrorState/ErrorState.module.css'
import { IconTile } from '../IconTile'

import styles from './WidgetStates.module.css'

/** Shared loading state for a widget (skeleton). */
export const WidgetLoading = ({ atTop = false }: { atTop?: boolean }) => (
  <div className={atTop ? styles.loadingAtTop : styles.loading} data-widget-renderer>
    <Skeleton active />
  </div>
)

/**
 * Shared empty state for list/data widgets — and for a page with nothing in it yet (C14).
 *
 * `children` is the ACTION slot, and it is why this now covers more than widgets. An empty state
 * that can only describe a void sends the reader away to find the thing that fills it; the one
 * place a "start something" control belongs is inside the emptiness it resolves. Without the slot,
 * a surface needing that control had to hand-roll its own `<Empty>` — which is exactly the drift
 * C14 exists to prevent, and the Portal Builder had already drifted that way.
 *
 * Optional, so every existing caller is unchanged and renders the same markup as before.
 *
 * While the widget shows the PREVIOUS selection's answer (context/StaleAnswerContext), nobody knows yet whether the
 * new one is empty: a loading placeholder stands there, with no words and no picture of "nothing".
 */
export const WidgetEmpty = ({ children, description }: { children?: ReactNode; description?: ReactNode }) => {
  const stale = useStaleAnswer()

  return (
    <div className={styles.empty}>
      {stale
        ? <Skeleton active paragraph={{ rows: 2 }} title={false} />
        : (
          <Empty description={description} image={Empty.PRESENTED_IMAGE_SIMPLE}>
            {children}
          </Empty>
        )}
    </div>
  )
}

/** A text with `marked` parts drawn as code, the marks left out: the technical text names fields in backticks. */
const withCodeMarks = (text: string): ReactNode[] => {
  const nodes: ReactNode[] = []
  text.split(/`([^`]+)`/).forEach((part, position) => { nodes.push(position % 2 ? <code key={`code-${nodes.length}`}>{part}</code> : part) })
  return nodes
}

/**
 * Shared error state for a widget. Optional `children` render extra detail; `onRetry` adds a Retry button.
 *
 * `technical`: the words for whoever wrote the page (what is missing, what the server said). They are not for the
 * reader, so the card says in plain words that this part cannot be shown and what to do, and the technical text
 * waits under "Details", closed. Without `technical`, `subtitle` is the sentence the reader sees, as before; with it,
 * `subtitle` is not used and `children` go inside "Details" after the text.
 */
export const WidgetError = ({ children, onRetry, subtitle, technical }: { children?: ReactNode; onRetry?: () => void; subtitle?: string; technical?: string }) => {
  const { t } = useTranslation()
  const folded = technical !== undefined
  return (
    <div className={styles.message} data-testid='widget-error'>
      <Result
        extra={onRetry ? <Button onClick={onRetry} type='primary'>{t('app.common.action.retry')}</Button> : undefined}
        status='error'
        subTitle={folded ? t('app.common.widget-states.cannot-show.subtitle') : subtitle}
        title={folded ? t('app.common.widget-states.cannot-show.title') : t('app.common.widget-states.error.title')}
      >
        {folded
          ? (
            <Collapse
              className={styles.details}
              ghost
              items={[{
                children: (
                  <>
                    {technical ? <p className={styles.technical}>{withCodeMarks(technical)}</p> : null}
                    {children}
                  </>
                ),
                key: 'details',
                label: t('app.common.widget-states.details'),
              }]}
              size='small'
            />
          )
          : children}
      </Result>
    </div>
  )
}

/**
 * A part of the page that has no address: snowplow left the reference without one (the thing it named is not there, or no longer readable to this
 * person). The same words wherever it happens: in a slot of the page, and, with `alone`, in a drawer or window where nothing else is beside it.
 * Nothing technical is shown: the reference's id goes to the console only.
 */
export const PartWithoutAddress = ({ alone = false }: { alone?: boolean }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.message} data-testid='part-without-address'>
      <Result
        status='error'
        subTitle={t(alone ? 'app.common.widget-states.no-address.alone' : 'app.common.widget-states.no-address.rest')}
        title={t('app.common.widget-states.no-address.title')}
      />
    </div>
  )
}

/**
 * Distinct, CALM timeout state — the server is reachable but slow / still working
 * (a request deadline, a cancelled fetch, or a 503/504 gateway timeout), as opposed
 * to a hard render error (`WidgetError`, red cross). Copy is reassuring, not alarming,
 * and offers a Retry. Rendered by WidgetRenderer when `isTimeoutError` classifies the
 * failure as transient-slow rather than a genuine error.
 */
export const WidgetTimeout = ({ onRetry, subtitle }: { onRetry?: () => void; subtitle?: string }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='widget-timeout'>
      <Result
        extra={onRetry ? <Button onClick={onRetry} type='primary'>{t('app.common.action.retry')}</Button> : undefined}
        status='info'
        subTitle={subtitle ?? t('app.common.widget-states.timeout.subtitle')}
        title={t('app.common.widget-states.timeout.title')}
      />
    </div>
  )
}

/**
 * What identifies a widget that could not be read: the resource, name and namespace its endpoint names, and the
 * HTTP status of the answer. The widget's own kind is not known here (its read is what failed), so the
 * resource as the endpoint names it (`tables`, `compositions`) stands in for it.
 */
export interface WidgetIdentity {
  name?: string | undefined
  namespace?: string | undefined
  resource?: string | undefined
  status?: number | undefined
}

/** The identity a widget endpoint (`/call?resource=tables&apiVersion=…&name=pods&namespace=krateo-system`) names. */
export const widgetIdentityOf = (endpoint: string, status?: number): WidgetIdentity => {
  const query = new URLSearchParams(endpoint.slice(endpoint.indexOf('?') + 1))

  return {
    name: query.get('name') || undefined,
    namespace: query.get('namespace') || undefined,
    resource: query.get('resource') || undefined,
    status,
  }
}

/**
 * The way out of a widget that answered "no" or "not here", rather than a dead end: Go back (one step in the
 * app's own history, the way a form's Cancel goes; with no in-app step behind this page, the navigation's first
 * page, the way Page404 and ForbiddenPage go), and Copy details, the support line (ForbiddenPage's) with what
 * identifies this widget, for the administrator. No "Request access": where such a request goes is not decided.
 * On a public page there is no Go back: its target is the signed-in app, which would send a visitor to sign-in.
 * `wholePage`: the page's own root could not be read (the way out is primary); otherwise a part of a page (ordinary buttons).
 */
const WidgetWayOut = ({ identity, wholePage = false }: { identity?: WidgetIdentity; wholePage?: boolean }) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Not `useRoutesContext`: that throws outside RoutesProvider, and a widget's state must never take the page down.
  const home = useContext(RoutesContext)?.menuRoutes[0]?.title?.trim()
  const back = appHistorySteps() > 0
  const { name, namespace, resource, status } = identity ?? {}
  // Built when the state is shown, so the time in it is when the person met it.
  const details = useMemo(() => buildSupportDetails({
    extra: [
      resource && name ? `${resource}/${name}` : resource ?? name,
      namespace ? t('app.common.widget-states.way-out.namespace', { namespace }) : undefined,
      status ? t('app.common.widget-states.way-out.status', { status }) : undefined,
    ].filter((part): part is string => !!part),
    path: pathname,
  }), [name, namespace, pathname, resource, status, t])
  let leave = t('app.auth.not-found.go-to-first')
  if (back) {
    leave = t('app.common.widget-states.way-out.go-back')
  } else if (home) {
    leave = t('app.auth.not-found.go-to', { page: home })
  }
  const goBack = isPublicPath(pathname) ? null : <Button key='leave' onClick={() => { void (back ? navigate(-1) : navigate(carryScopeParams('/'))) }} type={wholePage ? 'primary' : 'default'}>{leave}</Button>
  const copy = <CopyDetailsButton key='copy' label={t('app.shell.errors.render.copy')} text={details} />
  // The whole page refused or missing: the way out is the page's one call to action (primary), as ForbiddenPage and Page404.
  // Only a PART of the page: the rest works, so neither button is primary, and two such parts do not shout "leave" twice.
  return <div className={errorStyles.actions}>{wholePage ? [goBack, copy] : [copy, goBack]}</div>
}

/**
 * Distinct, CALM permission state — the server answered, and the answer was "no".
 *
 * A 403 is not a malfunction: the platform scopes reads per user by design, so "you may not see
 * this" is a legitimate, expected outcome that a red error cross actively misdescribes. Before
 * this, every non-401 failure collapsed into `WidgetError` and a denial was indistinguishable
 * from a 500 except by an HTTP status buried in a free-text sentence.
 *
 * No Retry: retrying a denial changes nothing, and offering it implies the failure is transient.
 * Not a dead end either: Go back and Copy details (WidgetWayOut).
 */
export const WidgetForbidden = ({ identity, subtitle, wholePage }: { identity?: WidgetIdentity; subtitle?: string; wholePage?: boolean }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='widget-forbidden'>
      <Result
        extra={<WidgetWayOut identity={identity} wholePage={wholePage} />}
        icon={<IconTile color='info' icon={['fas', 'lock']} />}
        status='info'
        subTitle={subtitle ?? t('app.common.widget-states.forbidden.subtitle')}
        title={t('app.common.widget-states.forbidden.title')}
      />
    </div>
  )
}

/**
 * Distinct NOT-FOUND state. The server answered and the object is not there — a deleted
 * composition, a stale link, a renamed resource. Also not a malfunction, and also not retryable;
 * the same way out as WidgetForbidden.
 */
export const WidgetNotFound = ({ identity, subtitle, wholePage }: { identity?: WidgetIdentity; subtitle?: string; wholePage?: boolean }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='widget-notfound'>
      <Result
        extra={<WidgetWayOut identity={identity} wholePage={wholePage} />}
        icon={<IconTile color='info' icon={['fas', 'magnifying-glass']} />}
        status='info'
        subTitle={subtitle ?? t('app.common.widget-states.not-found.subtitle')}
        title={t('app.common.widget-states.not-found.title')}
      />
    </div>
  )
}

/**
 * Distinct DEPENDENCY-FAILED state (424), snowplow#853. The widget CR itself was read fine —
 * what it needs in order to say anything is not on this cluster: the apiRef RESTAction, one of
 * its stages, a nested resolve, or the CRD a status check reads. The canonical case is a page
 * whose backing operator was never installed (/agents/new with no kagent).
 *
 * Before 424 this arrived as a 404 and rendered WidgetNotFound. It must NOT fall through to
 * WidgetError: a component that is simply absent from this installation is an expected outcome,
 * not a malfunction, and the red cross misdescribes it exactly as it did for a 403.
 *
 * It DOES offer a Check again button, unlike WidgetForbidden and WidgetNotFound (whose way out is
 * Go back), and the difference is the recovery path rather than the tone. An error answer carries no `/refreshes` arming headers, so
 * a tab sitting on a 424 is never told when the operator finally appears -- it would otherwise
 * clear only on navigation or a reload. And unlike a denial or a deleted object, "install the
 * missing component" is the expected next step here, often taken by the same person with this
 * tab still open.
 *
 * Hence "Check again" rather than "Retry": before the install it honestly changes nothing, and
 * it does not imply the failure was transient the way Retry does.
 *
 * `subtitle` is snowplow's own message for the failed dependency and is rendered verbatim as
 * reader-facing copy, so it must never carry identity or credentials.
 */
export const WidgetDependencyMissing = ({ onRetry, subtitle }: { onRetry?: () => void; subtitle?: string }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='widget-dependency-missing'>
      <Result
        extra={onRetry ? <Button onClick={onRetry} type='primary'>{t('app.common.widget-states.dependency-missing.check-again')}</Button> : undefined}
        status='info'
        subTitle={subtitle ?? t('app.common.widget-states.dependency-missing.subtitle')}
        title={t('app.common.widget-states.dependency-missing.title')}
      />
    </div>
  )
}

/**
 * The PAGE-level states of a public page (public/PublicPage.tsx). P1 and P2 are approved as drawn
 * (mockup v3, "Public page states"): the WidgetStates frame around an info Result, no brand band,
 * and a plain "Sign in" link — a link, never a redirect, because a visitor without an account must
 * be able to stay on the explanation.
 *
 * P1 is snowplow's 401 on an anonymous read: this installation does not serve the public identity
 * at all. P2 is a 403 (or a 404 — an anonymous visitor is told no more than that the page is not
 * shared): it may serve public pages, but not this one. P2 also covers a short address
 * (`/public/<slug>`) on an installation whose config names no public-pages namespace; the caller
 * then passes a `subtitle` that says so.
 *
 * P3 (`PublicPageUnavailable`) is snowplow's 503 on the page root: the public identity is
 * temporarily unavailable (for example mid-roll). The same frame, with a Retry where the others
 * have the Sign in link: it is not a sign-in problem, so it never mentions signing in.
 */
const SignInLink = () => {
  const { t } = useTranslation()
  return <Typography.Link href='/login'>{t('app.common.widget-states.public.sign-in')}</Typography.Link>
}

export const PublicServingOff = () => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='public-serving-off'>
      <Result
        extra={<SignInLink />}
        status='info'
        subTitle={t('app.common.widget-states.public.serving-off.subtitle')}
        title={t('app.common.widget-states.public.serving-off.title')}
      />
    </div>
  )
}

export const PublicPageNotShared = ({ subtitle }: { subtitle?: string }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='public-page-not-shared'>
      <Result
        extra={<SignInLink />}
        status='info'
        subTitle={subtitle ?? t('app.common.widget-states.public.not-shared.subtitle')}
        title={t('app.common.widget-states.public.not-shared.title')}
      />
    </div>
  )
}

export const PublicPageUnavailable = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.timeout} data-testid='public-page-unavailable'>
      <Result
        extra={<Button onClick={onRetry} type='primary'>{t('app.common.action.retry')}</Button>}
        status='info'
        subTitle={t('app.common.widget-states.public.unavailable.subtitle')}
        title={t('app.common.widget-states.public.unavailable.title')}
      />
    </div>
  )
}

/**
 * Classify a fetch failure as a TIMEOUT (calm, retryable) vs a hard error. True for
 * request deadlines, cancelled/aborted fetches, and 503/504 gateway timeouts —
 * detected from the HTTP status when present, otherwise from the message class. Pure
 * so it can be unit-tested and reused by WidgetRenderer.
 */
export const isTimeoutError = (error: unknown): boolean => {
  const status = (error as { status?: number } | null)?.status
  if (status === 503 || status === 504) { return true }

  let rawMessage = ''
  if (error instanceof Error) {
    rawMessage = error.message
  } else if (typeof error === 'string') {
    rawMessage = error
  }
  const message = rawMessage.toLowerCase()
  if (!message) { return false }

  return (
    message.includes('deadline')
    || message.includes('timeout')
    || message.includes('timed out')
    || message.includes('canceled')
    || message.includes('cancelled')
    || message.includes('aborted')
    || message.includes('503')
    || message.includes('504')
  )
}

export type SlotFailureKind = 'dependency' | 'error' | 'forbidden' | 'not-found' | 'timeout'

const SLOT_SENTENCE: Record<SlotFailureKind, AppMessageKey> = {
  dependency: 'app.common.widget-states.slot.dependency',
  error: 'app.common.widget-states.slot.error',
  forbidden: 'app.common.widget-states.slot.forbidden',
  'not-found': 'app.common.widget-states.slot.not-found',
  timeout: 'app.common.widget-states.slot.timeout',
}

/**
 * A widget's failure in a SMALL CHROME SLOT (context/ChromeSlotContext): one line, clipped to the
 * slot's own box, saying what could not load. The backend's own words win when it sent any (X3), cut
 * to one line with the full text on hover; without them the line names the kind of failure.
 *
 * No Retry here. The slots are ambient chrome, so a button in each of them put three Retry buttons
 * on a page whose body already has the one that matters. The slot reads again with the page.
 */
export const WidgetSlotNotice = ({ detail, kind }: { detail?: string; kind: SlotFailureKind }) => {
  const { t } = useTranslation()
  const sentence = detail ?? t(SLOT_SENTENCE[kind])
  return (
    <div className={styles.slot} data-slot-failure={kind} data-testid='widget-slot-notice' role='status' title={sentence}>
      <svg aria-hidden='true' className={kind === 'error' ? `${styles.slotIcon} ${styles.slotIconError}` : styles.slotIcon} fill='none' height='16' strokeLinecap='round' strokeWidth='2' viewBox='0 0 24 24' width='16'>
        <circle cx='12' cy='12' r='9' />
        <path d={kind === 'error' ? 'M9 9l6 6M15 9l-6 6' : 'M12 8v5M12 16.5v.5'} />
      </svg>
      <span className={styles.slotText}>{sentence}</span>
    </div>
  )
}
