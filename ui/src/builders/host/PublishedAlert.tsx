/**
 * The answer to the person's Publish, drawn above the builder: a refusal in its words, or "Published"
 * with the change request's link and what happens next (nextStepAfterMerge): said as "once the change
 * request merges" until the platform reports that it merged (useChangeRequestState), then offered as a link.
 * Where the merge cannot be read (another SCM, a closed request the provider cannot call merged) the
 * sentence stays.
 */
import { Alert, Button } from 'antd'
import { useContext } from 'react'
import { Link } from 'react-router'

import { offerableRoutes } from '../../context/routePath'
import { RoutesContext } from '../../context/RoutesContext'
import { t } from '../../i18n'

import { nextStepAfterMerge } from './nextStep'
import { useChangeRequestState } from './useChangeRequestState'

export interface PublishedAnswer {
  denial: string | null
  deepLink: string | null
  claim?: { namespace: string; publishName: string }
}

export const PublishedAlert = ({ delays, draftKind, onClose, published }: { delays?: { first: number; max: number }; draftKind: string; onClose: () => void; published: PublishedAnswer }) => {
  // `useContext`, not a throwing hook: a builder mounts bare in tests, and then names no next step.
  const routes = useContext(RoutesContext)
  const menuRoutes = routes ? offerableRoutes(routes.menuRoutes, routes.deniedRoutes) : undefined
  // Only a publish that landed has a step after it.
  const nextStep = published.denial ? null : nextStepAfterMerge(draftKind, menuRoutes ?? [])
  const merged = useChangeRequestState(published.denial ? undefined : published.claim, delays) === 'merged'
  return (
    <Alert
      action={published.deepLink
        ? <Button href={published.deepLink} rel='noreferrer' target='_blank' type='link'>{t('app.builder.host.open-change-request')}</Button>
        : null}
      closable
      description={nextStep ? (
        <span data-testid='builder-next-step'>
          {merged ? t(nextStep.mergedMessage) : t(nextStep.message)}
          {merged ? <>{' '}<Link to={nextStep.route}>{t(nextStep.action)}</Link></> : null}
        </span>
      ) : undefined}
      onClose={onClose}
      showIcon
      title={published.denial ?? t(merged ? 'app.builder.host.published-merged' : 'app.builder.host.published')}
      type={published.denial ? 'warning' : 'success'}
    />
  )
}

export default PublishedAlert
