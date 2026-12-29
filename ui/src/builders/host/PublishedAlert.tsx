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

import { offerableRoutes } from '../../context/routePath'
import { RoutesContext } from '../../context/RoutesContext'
import { useTranslation } from '../../i18n'
import Steps from '../../widgets/Steps/Steps'

import { nextStepAfterMerge } from './nextStep'
import styles from './PublishedAlert.module.css'
import { useChangeRequestState } from './useChangeRequestState'
import { usePublishStages } from './usePublishStages'

export interface PublishedAnswer {
  denial: string | null
  deepLink: string | null
  claim?: { namespace: string; publishName: string }
}

export const PublishedAlert = ({ delays, draftKind, onClose, published }: { delays?: { first: number; max: number }; draftKind: string; onClose: () => void; published: PublishedAnswer }) => {
  // BuilderHost draws this, not WidgetRenderer: subscribe, so a language change redraws it in place.
  const { t } = useTranslation()
  // `useContext`, not a throwing hook: a builder mounts bare in tests, and then names no next step.
  const routes = useContext(RoutesContext)
  const menuRoutes = routes ? offerableRoutes(routes.menuRoutes, routes.deniedRoutes) : undefined
  // Only a publish that landed has a step after it.
  const nextStep = published.denial ? null : nextStepAfterMerge(draftKind, menuRoutes ?? [])
  const merged = useChangeRequestState(published.denial ? undefined : published.claim, delays) === 'merged'
  // The four stages (claim, repository, files, change request), read from the objects: a reload or a new tab shows the same. The title and the colour
  // follow from the same reads (publishVerdict): "Published" only once the change request is really open.
  const read = usePublishStages(published.denial ? undefined : published.claim, published.deepLink !== null)
  const stages = read?.stages
  const verdict = read?.verdict
  // A publish that names no claim has no objects to read: the answer itself says it landed.
  const named = !published.denial && !!published.claim
  let kind: 'open' | 'merged' | 'running' | 'stopped' | 'unread' = 'open'
  // The change request's own read says merged; otherwise the stages do.
  if (named) { kind = merged ? 'merged' : verdict?.kind ?? 'unread' }
  const stage = verdict && 'stage' in verdict ? verdict.stage : ''
  const titles = {
    merged: t('app.builder.host.published-merged'),
    open: t('app.builder.host.published'),
    running: t('app.builder.host.publishing-stage', { stage }),
    stopped: t('app.builder.host.publishing-stopped', { stage }),
    unread: t('app.builder.host.publishing-unread'),
  }
  const types = { merged: 'success', open: 'success', running: 'info', stopped: 'error', unread: 'info' } as const
  // Under the stages, full width of the text: beside them it squeezed them to a third on a narrow screen.
  const open = published.deepLink
    ? <div><Button href={published.deepLink} rel='noreferrer' target='_blank' type='link'>{t('app.builder.host.open-change-request')}</Button></div>
    : null
  return (
    <Alert
      closable
      description={nextStep || stages || open ? (
        <>
          {nextStep ? (
            <span data-testid='builder-next-step'>
              {merged ? t(nextStep.mergedMessage) : t(nextStep.message)}
              {merged ? <>{' '}<Link to={nextStep.route}>{t(nextStep.action)}</Link></> : null}
            </span>
          ) : null}
          {stages ? (
            <div className={styles.stages} data-testid='builder-publish-stages'>
              <Steps
                resourcesRefs={{ items: [] }}
                uid='builder-publish-stages'
                widgetData={{ items: stages.map(({ description, status, title }) => ({ ...(description ? { description } : {}), status, title })) }}
              />
            </div>
          ) : null}
          {open}
        </>
      ) : undefined}
      onClose={onClose}
      showIcon
      title={published.denial ?? titles[kind]}
      type={published.denial ? 'warning' : types[kind]}
    />
  )
}

export default PublishedAlert
