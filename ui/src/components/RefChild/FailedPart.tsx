/**
 * A PART SNOWPLOW COULD NOT LOAD, SHOWN IN ITS OWN SLOT (approved mockup
 * https://claude.ai/artifact/1yZY3r6QkbzfD78XjdyhTq).
 *
 * snowplow >= 1.12.75 reports a referenced part it could not load as `allowed: false` WITH an `error`
 * (a k8s-style Status), where earlier it vanished. Hiding it like a permission denial left a hole the
 * reader could not tell from an empty slot. A plain denial (no `error`) is NOT shown: a denial reads as
 * absence (X2). Two treatments:
 *   transient  the cluster did not answer (discovery failed): the message and Try again
 *   signin     the part's lookup refused the credential (401): the message and Sign in again, which
 *              opens the portal's session-expired flow and re-reads the parent once resumed
 *   permanent  the type is not installed, the apiVersion is invalid, or the lookup was refused (403):
 *              the message and who can fix it, and no retry, which could not succeed
 * The message is snowplow's, verbatim: built from the ref's coordinates only.
 */
import { ExclamationCircleOutlined, LoginOutlined, ReloadOutlined, WarningOutlined } from '@ant-design/icons'
import { Button, Tooltip, Typography } from 'antd'
import { useContext } from 'react'

import { ParentRefetchContext } from '../../context/ParentRefetchContext'
import { type AppMessageKey, t, useTranslation } from '../../i18n'
import { useWidgetTransport } from '../../transport/widgetTransport'
import type { RefFailure } from '../../types/Widget'

import styles from './FailedPart.module.css'

export type FailureKind = 'permanent' | 'signin' | 'transient'

const PERMANENT_CAUSES = new Set(['APIVersionInvalid', 'TypeNotInstalled'])

/**
 * Which treatment a failure gets, keyed on snowplow's structured cause, never its message text (not a
 * contract). A missing type or an invalid apiVersion cannot be fixed by retrying; a cluster that did not
 * answer can. snowplow 1.12.75 names only TypeNotInstalled (424); an invalid apiVersion and a discovery
 * that failed without a code are both a bare 500 with no cause, so a bare 500 is TRANSIENT (a retry is
 * harmless) until snowplow #1576 adds APIVersionInvalid / DiscoveryFailed to every class.
 */
export const failureKind = (failure: RefFailure): FailureKind => {
  const causes = failure.details?.causes ?? []
  // The part's OWN code (snowplow puts discovery's answer on the Status, #1576 DiscoveryFailed): a
  // refused credential (401) or a refusal (403) can never succeed on a retry. 401 → sign in again
  // through the portal's session-expired flow; 403 → permanent, an admin grants access. Diego,
  // 2026-11-22 (snowplow's point).
  if (failure.code === 401) { return 'signin' }
  if (failure.code === 403 || failure.code === 424 || causes.some((cause) => cause.reason && PERMANENT_CAUSES.has(cause.reason))) { return 'permanent' }
  return 'transient'
}

/** Who can act on a permanent failure, in the reader's words. */
const whoFixes = (failure: RefFailure): string => {
  if (failure.code === 403) { return t('app.common.failed-part.who-fixes.no-access') }
  return failure.code === 424 || failure.details?.causes?.some((cause) => cause.reason === 'TypeNotInstalled')
    ? t('app.common.failed-part.who-fixes.install')
    : t('app.common.failed-part.who-fixes.author')
}

const HEADS: Record<FailureKind, AppMessageKey> = {
  permanent: 'app.common.failed-part.head.load',
  signin: 'app.common.failed-part.head.sign-in',
  transient: 'app.common.failed-part.head.load',
}

const FailedPart = ({ density = 'block', failure, title }: { density?: 'block' | 'inline'; failure: RefFailure; title?: string }) => {
  const { t } = useTranslation()
  const refetch = useContext(ParentRefetchContext)
  const kind = failureKind(failure)
  const message = failure.message || t('app.common.failed-part.message-fallback')
  // A 401 on the part: the in-place session resume, then re-read the parent once resumed. Taken from
  // the transport in context, NEVER imported: FailedPart renders on public pages too, and the resume
  // must stay unreachable from them (transport/tokenReach.test.ts). The anonymous transport has no
  // `session`, so a public page shows no Sign in again (there is no session to resume).
  const { session } = useWidgetTransport()
  const signInAgain = async () => {
    if (!session) { return }
    const outcome = await session.resume()
    if (outcome === 'resumed') { refetch?.() }
  }

  if (density === 'inline') {
    return (
      <Tooltip title={message}>
        <Typography.Text data-failed-part={kind} type={kind === 'permanent' ? 'danger' : 'warning'}>
          {kind === 'permanent' ? <ExclamationCircleOutlined /> : <WarningOutlined />}
        </Typography.Text>
      </Tooltip>
    )
  }

  return (
    <div className={styles.failedPart} data-failed-part={kind} role='status'>
      <Typography.Text className={styles.head} strong type={kind === 'permanent' ? 'danger' : 'warning'}>
        {kind === 'permanent' ? <ExclamationCircleOutlined /> : <WarningOutlined />}
        {' '}
        {title ?? t(HEADS[kind])}
      </Typography.Text>
      <Typography.Text type='secondary'>{message}</Typography.Text>
      {kind === 'permanent' && <Typography.Text className={styles.facts} type='secondary'>{[failure.code, whoFixes(failure)].filter(Boolean).join(' · ')}</Typography.Text>}
      {kind === 'transient' && refetch && <Button icon={<ReloadOutlined />} onClick={() => { refetch() }} size='small'>{t('app.common.failed-part.try-again')}</Button>}
      {kind === 'signin' && session && (
        <Button
          icon={<LoginOutlined />}
          onClick={() => { void signInAgain() }}
          size='small'
        >
          {t('app.common.failed-part.sign-in-again')}
        </Button>
      )}
    </div>
  )
}

export default FailedPart
