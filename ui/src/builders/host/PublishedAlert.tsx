/**
 * The answer to the person's Publish, drawn above the builder: a refusal in its words, or "Published"
 * with the change request's link and what happens next (nextStepAfterMerge) — said as "once the change
 * request merges". The publish status does not report the merge, so no link to the next page is offered yet.
 */
import { Alert, Button } from 'antd'
import { useContext } from 'react'

import { RoutesContext } from '../../context/RoutesContext'
import { t } from '../../i18n'

import { nextStepAfterMerge } from './nextStep'

export interface PublishedAnswer {
  denial: string | null
  deepLink: string | null
}

export const PublishedAlert = ({ draftKind, onClose, published }: { draftKind: string; onClose: () => void; published: PublishedAnswer }) => {
  // `useContext`, not a throwing hook: a builder mounts bare in tests, and then names no next step.
  const menuRoutes = useContext(RoutesContext)?.menuRoutes
  // Only a publish that landed has a step after it.
  const nextStep = published.denial ? null : nextStepAfterMerge(draftKind, menuRoutes ?? [])
  return (
    <Alert
      action={published.deepLink
        ? <Button href={published.deepLink} rel='noreferrer' target='_blank' type='link'>{t('app.builder.host.open-change-request')}</Button>
        : null}
      closable
      description={nextStep ? (
        <span data-testid='builder-next-step'>{t(nextStep.message)}</span>
      ) : undefined}
      onClose={onClose}
      showIcon
      title={published.denial ?? t('app.builder.host.published')}
      type={published.denial ? 'warning' : 'success'}
    />
  )
}

export default PublishedAlert
