/**
 * What the builder could not put in templates/krateo-topology.yaml, and why (topology.ts planTopology):
 * a resource whose template is not annotated (with the one line to add), a template the chart does not
 * hold, a gap in a chain, and a file the author wrote that the builder will not overwrite. Renders
 * nothing when there is nothing to say, so a chart with every node bound, or with no descriptor,
 * shows no notice.
 */
import { Alert } from 'antd'
import { useMemo } from 'react'

import { useTranslation } from '../../i18n'

import { annotationLine, planTopology, TOPOLOGY_ANNOTATION, TOPOLOGY_TEMPLATE_PATH } from './topology'

export interface TopologyNoticeProps {
  files: Readonly<Record<string, string>>
}

const TopologyNotice = ({ files }: TopologyNoticeProps) => {
  const { t } = useTranslation()
  const plan = useMemo(() => planTopology(files), [files])
  const handWritten = plan.status === 'hand-written'
  if (!plan.leftOut.length && !plan.gaps.length && !handWritten) { return null }
  return (
    <Alert
      data-testid='topology-notice'
      description={(
        <ul>
          {plan.leftOut.map((each) => (
            <li key={each.id}>
              {each.why === 'no-template'
                ? t('app.blueprint.topology.no-template', { id: each.id, template: each.template })
                : t('app.blueprint.topology.not-annotated', { annotation: TOPOLOGY_ANNOTATION, id: each.id, line: annotationLine(each.id), template: each.template })}
            </li>
          ))}
          {plan.gaps.length ? <li>{t('app.blueprint.topology.gap', { count: plan.gaps.length, ids: plan.gaps.join(', ') })}</li> : null}
          {handWritten ? <li>{t('app.blueprint.topology.hand-written', { path: TOPOLOGY_TEMPLATE_PATH })}</li> : null}
        </ul>
      )}
      message={t('app.blueprint.topology.title')}
      showIcon
      type='info'
    />
  )
}

export default TopologyNotice
