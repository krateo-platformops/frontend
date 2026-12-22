/**
 * Shows what a step-up that could not go on has to say (stepUpNotice.ts): a dead end with Close, "took too
 * long" with Verify again, and a toast for a return the tab did not ask for. Mounted once in the Shell.
 * None of them loops back to the provider by itself.
 */
import { App, Modal } from 'antd'
import { useEffect } from 'react'

import { dismissButtonProps } from '../components/DismissButton'
import { useConfigContext } from '../context/ConfigContext'
import { useTranslation } from '../i18n'
import { LAYER } from '../theme/layers'

import { resolveStepUpOffer, startStepUp } from './stepUpFlow'
import { dismissStepUpNotice, type StepUpNotice as Notice, useStepUpNotice } from './stepUpNotice'

const copyOf = (notice: Notice, t: ReturnType<typeof useTranslation>['t']): { title: string; text: string } => {
  switch (notice.kind) {
    case 'different-person':
      return { text: t('app.stepup.different-person.description'), title: t('app.stepup.different-person.title') }
    case 'cannot-reach':
      return { text: t('app.stepup.cannot-reach.description'), title: t('app.stepup.cannot-reach.title') }
    case 'stale':
      return { text: t('app.stepup.stale.description'), title: t('app.stepup.stale.title') }
    case 'second-factor':
      return { text: t('app.stepup.second-factor.text'), title: t('app.stepup.second-factor.title') }
    case 'second-factor-refused':
      return { text: t('app.stepup.second-factor.refused-text'), title: t('app.stepup.second-factor.refused-title') }
    case 'failed':
      return { text: notice.text ?? '', title: notice.title ?? '' }
    case 'not-used':
      return { text: t('app.stepup.not-used.description'), title: t('app.stepup.not-used.title') }
    default:
      return { text: t('app.stepup.not-configured.description'), title: t('app.auth.failure.step-up-not-configured.title') }
  }
}

const StepUpNoticeHost = () => {
  const { t } = useTranslation()
  const { notification } = App.useApp()
  const { config } = useConfigContext()
  const notice = useStepUpNotice()

  // A return that matched nothing is a toast: the page loads normally and nothing is blocked.
  useEffect(() => {
    if (notice?.kind !== 'not-used') { return }
    notification.info({ description: copyOf(notice, t).text, message: copyOf(notice, t).title, placement: 'bottomLeft' })
    dismissStepUpNotice()
  }, [notice, notification, t])

  if (notice === null || notice.kind === 'not-used') { return null }
  const { text, title } = copyOf(notice, t)
  const retry = notice.kind === 'stale' || notice.kind === 'second-factor' || notice.kind === 'second-factor-refused' ? notice.retry : undefined

  const verifyAgain = async () => {
    dismissStepUpNotice()
    if (!retry) { return }
    const offer = await resolveStepUpOffer(config?.api.AUTHN_API_BASE_URL ?? '')
    if (offer.ok) { await startStepUp(offer, retry) }
  }

  return (
    <Modal
      cancelButtonProps={retry ? dismissButtonProps : { style: { display: 'none' } }}
      cancelText={t('app.common.action.cancel')}
      closable={false}
      maskClosable={false}
      okText={retry ? t(notice.kind === 'stale' ? 'app.stepup.stale.verify-again' : 'app.stepup.second-factor.continue') : t('app.stepup.notice.close')}
      onCancel={dismissStepUpNotice}
      onOk={retry ? () => { void verifyAgain() } : dismissStepUpNotice}
      open
      title={title}
      zIndex={LAYER.CONFIRM}
    >
      {text}
    </Modal>
  )
}

export default StepUpNoticeHost
