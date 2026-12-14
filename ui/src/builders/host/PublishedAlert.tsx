/**
 * The answer to the person's Publish, drawn above the builder: a refusal in its words, or "Published"
 * with the change request's link and the ONE step after it (nextStepAfterMerge) — said as "once the
 * change request merges", because the frontend cannot see the merge.
 */
import { Alert, Button } from 'antd'
import { useContext } from 'react'
import { Link } from 'react-router'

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
        <span data-testid='builder-next-step'>
          {t(nextStep.message)}
          {' '}
          <Link to={nextStep.route}>{t(nextStep.action)}</Link>
        </span>
      ) : undefined}
      onClose={onClose}
      showIcon
      title={published.denial ?? t('app.builder.host.published')}
      type={published.denial ? 'warning' : 'success'}
    />
  )
}

export default PublishedAlert
