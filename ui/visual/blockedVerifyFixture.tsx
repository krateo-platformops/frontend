import { App as AntdApp, Button, Typography } from 'antd'
import { useEffect } from 'react'

import VerifiedNote from '../src/components/Shell/VerifiedNote'
import { useTranslation } from '../src/i18n'
import { writeVerifiedNote } from '../src/stepup/verifiedNote'
import { runVerifyingConfirm } from '../src/stepup/verifyConfirm'

import type { Fixtures } from './harness'

/**
 * `?fixture=blocked-verify&from=form|button&lang=en|it`: the REAL verification dialog (runVerifyingConfirm) opened in a browser whose
 * window.open refuses, and the click on Verify taken, so the dialog shows its "blocked" view: from a Form (with the line that says what
 * is lost) or from a button that reopens by itself (without it).
 * `?fixture=verified-note&after=form|again&lang=en|it`: the note the shell draws above the page after coming back from the full page.
 * The words are the catalogue's (the Settings page's share dialog), so the Italian pictures are Italian throughout.
 */
const Blocked = ({ fromForm }: { fromForm: boolean }) => {
  const { t } = useTranslation()
  const { modal } = AntdApp.useApp()
  useEffect(() => {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', groups: [], strategy: { kind: 'oidc', name: 'idp' }, user: { displayName: 'ada', username: 'ada' } }))
    window.open = () => null
    void runVerifyingConfirm({
      authnBase: 'http://authn.test',
      base: () => ({ content: <Typography.Paragraph>{t('app.settings.access-share.confirm-message')}</Typography.Paragraph>, okText: t('app.settings.access-share.submit'), title: t('app.settings.access-share.confirm-title'), width: 560 }),
      host: modal,
      request: { acr: 'gold', fromForm, label: t('app.settings.access-share.title'), reopen: fromForm ? null : { actionId: 'revoke', widget: 'Table:krateo-system/x' } },
      returnTo: '/',
      timeoutMs: 600_000,
    })
  }, [modal, fromForm, t])
  return <Typography.Title level={3}>{t('app.settings.header.title')}</Typography.Title>
}

const Note = ({ after }: { after: 'again' | 'form' }) => {
  const { t } = useTranslation()
  writeVerifiedNote(after)
  return (
    <div>
      <VerifiedNote />
      <Typography.Title level={3}>{t('app.settings.access-share.title')}</Typography.Title>
      <Button disabled>{t('app.settings.access-share.submit')}</Button>
    </div>
  )
}

export const followsLang = ['blocked-verify', 'verified-note']

export const fixtures: Fixtures = {
  'blocked-verify': (params) => <Blocked fromForm={params.get('from') === 'form'} />,
  'verified-note': (params) => <Note after={params.get('after') === 'again' ? 'again' : 'form'} />,
}
