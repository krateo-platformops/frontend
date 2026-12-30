import { App as AntdApp, Typography } from 'antd'
import { useEffect } from 'react'

import VerifiedNote from '../src/components/Shell/VerifiedNote'
import { haltedSentence, type HaltReason } from '../src/hooks/setStepUp'
import { useTranslation } from '../src/i18n'
import { requestResume } from '../src/stepup/stepUpPending'
import { runVerifyingConfirm } from '../src/stepup/verifyConfirm'

import type { Fixtures } from './harness'

/**
 * `?fixture=set-verify&lang=en|it`: the REAL verification dialog of a write set whose first step is already written.
 * `?fixture=set-halted&why=unverified|changed|unread|expired|unavailable`: the message a set leaves when it does not go on from there.
 * `?fixture=reopen-waits`: the note above the page when the action to reopen is not on it (nothing here ever takes the request).
 */
const OPS = [
  { path: '/call?resource=roles&apiVersion=rbac.authorization.k8s.io%2Fv1&namespace=team-a', payload: { kind: 'Role', metadata: { name: 'share-orders-ada' } }, verb: 'POST' as const },
  { path: '/call?resource=rolebindings&apiVersion=rbac.authorization.k8s.io%2Fv1&namespace=team-a', payload: { kind: 'RoleBinding', metadata: { name: 'share-orders-ada' } }, verb: 'POST' as const },
]

const Dialog = () => {
  const { t } = useTranslation()
  const { modal } = AntdApp.useApp()
  useEffect(() => {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', groups: [], strategy: { kind: 'oidc', name: 'idp' }, user: { displayName: 'ada', username: 'ada' } }))
    void runVerifyingConfirm({
      authnBase: 'http://authn.test',
      base: () => ({ content: <Typography.Paragraph>{t('app.settings.access-share.confirm-message')}</Typography.Paragraph>, okText: t('app.settings.access-share.submit'), title: t('app.settings.access-share.confirm-title'), width: 560 }),
      host: modal,
      request: { acr: 'gold', applied: 1, fromForm: true, label: t('app.stepup.action.rbac-rolebindings-write'), reopen: null },
      returnTo: '/',
      timeoutMs: 600_000,
    })
  }, [modal, t])
  return <Typography.Title level={3}>{t('app.settings.header.title')}</Typography.Title>
}

const Halted = ({ why }: { why: HaltReason }) => {
  const { t } = useTranslation()
  const { notification } = AntdApp.useApp()
  useEffect(() => {
    notification.error({ description: haltedSentence(why, OPS, 1), duration: 0, message: t('app.common.actions.set.partially-applied') })
  }, [notification, t, why])
  return <Typography.Title level={3}>{t('app.settings.header.title')}</Typography.Title>
}

const Waits = () => {
  const { t } = useTranslation()
  useEffect(() => { requestResume({ acr: 'gold', action: { actionId: 'stop', widget: 'Table:krateo-system/gone' } }) }, [])
  return (
    <div>
      <VerifiedNote />
      <Typography.Title level={3}>{t('app.settings.header.title')}</Typography.Title>
    </div>
  )
}

export const followsLang = ['set-verify', 'set-halted', 'reopen-waits']

const REASONS: readonly HaltReason[] = ['changed', 'expired', 'unavailable', 'unread']
const reasonOf = (raw: string | null): HaltReason => REASONS.find((reason) => reason === raw) ?? 'unverified'

export const fixtures: Fixtures = {
  'reopen-waits': () => <Waits />,
  'set-halted': (params) => <Halted why={reasonOf(params.get('why'))} />,
  'set-verify': () => <Dialog />,
}
