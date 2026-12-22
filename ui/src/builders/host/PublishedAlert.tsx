/**
 * The answer to the person's Publish, drawn above the builder: a refusal in its words, or "Published"
 * with the change request's link and what happens next (nextStepAfterMerge): said as "once the change
 * request merges" until the platform reports that it merged (useChangeRequestState), then offered as a link.
 * Where the merge cannot be read (another SCM, a closed request the provider cannot call merged) the
 * sentence stays. Under it, four stages (claim, repository, files, change request) read from the objects, each
 * with the platform's own reason when it is stuck.
 */
import { Alert, Button } from 'antd'
import { useContext } from 'react'
import { Link } from 'react-router'

import { RoutesContext } from '../../context/RoutesContext'
import { t } from '../../i18n'
import Steps from '../../widgets/Steps/Steps'

import { nextStepAfterMerge } from './nextStep'
import { useChangeRequestState } from './useChangeRequestState'
import { usePublishStages } from './usePublishStages'

export interface PublishedAnswer {
  denial: string | null
  deepLink: string | null
  claim?: { namespace: string; publishName: string }
}

export const PublishedAlert = ({ delays, draftKind, onClose, published }: { delays?: { first: number; max: number }; draftKind: string; onClose: () => void; published: PublishedAnswer }) => {
  // `useContext`, not a throwing hook: a builder mounts bare in tests, and then names no next step.
  const menuRoutes = useContext(RoutesContext)?.menuRoutes
  // Only a publish that landed has a step after it.
  const nextStep = published.denial ? null : nextStepAfterMerge(draftKind, menuRoutes ?? [])
  const merged = useChangeRequestState(published.denial ? undefined : published.claim, delays) === 'merged'
  // The four stages (claim, repository, files, change request), read from the objects: a reload or a new tab shows the same.
  const stages = usePublishStages(published.denial ? undefined : published.claim, published.deepLink !== null)
  return (
    <Alert
      action={published.deepLink
        ? <Button href={published.deepLink} rel='noreferrer' target='_blank' type='link'>{t('app.builder.host.open-change-request')}</Button>
        : null}
      closable
      description={nextStep || stages ? (
        <>
          {nextStep ? (
            <span data-testid='builder-next-step'>
              {merged ? t(nextStep.mergedMessage) : t(nextStep.message)}
              {merged ? <>{' '}<Link to={nextStep.route}>{t(nextStep.action)}</Link></> : null}
            </span>
          ) : null}
          {stages ? (
            <div data-testid='builder-publish-stages'>
              <Steps
                resourcesRefs={{ items: [] }}
                uid='builder-publish-stages'
                widgetData={{ items: stages.map(({ description, status, title }) => ({ ...(description ? { description } : {}), status, title })) }}
              />
            </div>
          ) : null}
        </>
      ) : undefined}
      onClose={onClose}
      showIcon
      title={published.denial ?? t(merged ? 'app.builder.host.published-merged' : 'app.builder.host.published')}
      type={published.denial ? 'warning' : 'success'}
    />
  )
}

export default PublishedAlert
