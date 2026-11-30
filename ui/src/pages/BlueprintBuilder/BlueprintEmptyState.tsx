/**
 * What the Blueprint Builder shows when there is no chart for it to edit.
 *
 * TWO CASES, and each names what is missing and what to do (C14, P16):
 *
 *   - Nothing is held. Say so, and offer Start — the Portal Builder's empty state, for charts.
 *   - A PORTAL PAGE draft is held. One store holds one draft, so this builder cannot start a chart
 *     while it is there, and it has no business reading a page set as a chart: page drafts carry a
 *     Chart.yaml and a values.schema.json too, and a graph drawn from them would be nonsense that
 *     looks like a chart. So the page is PARKED — named, never read — with the way to it, and a way
 *     to discard it for someone who came here to start a chart. The mirror of the Portal Builder
 *     parking a blueprint.
 *
 * Through `WidgetEmpty`, the shared empty treatment, with its action slot.
 */
import { Button, Popconfirm, Space } from 'antd'
import { Link } from 'react-router'

import { dismissButtonProps } from '../../components/DismissButton'
import { WidgetEmpty } from '../../components/WidgetStates'
import { useTranslation } from '../../i18n'

export const PORTAL_BUILDER_COMPOSE_PATH = '/portal-builder/compose'

export const BlueprintEmptyState = ({ onDiscard, onStart, parkedPage }: {
  onDiscard: () => void
  onStart: () => void
  parkedPage: boolean
}) => {
  const { t } = useTranslation()
  if (parkedPage) {
    return (
      <WidgetEmpty
        description={t('app.blueprint.empty.parked')}
      >
        <Space wrap>
          {/* A client-side navigation: the held draft lives in this tab's memory, and a full page
              load would drop the very draft it is sending the person to. */}
          <Link to={PORTAL_BUILDER_COMPOSE_PATH}>{t('app.blueprint.empty.open-portal-builder')}</Link>
          <Popconfirm cancelButtonProps={dismissButtonProps} cancelText={t('app.blueprint.empty.keep')}
            okButtonProps={{ danger: true }}
            okText={t('app.blueprint.empty.discard')}
            onConfirm={onDiscard}
            title={t('app.blueprint.empty.discard-title')}
          >
            <Button danger>{t('app.blueprint.empty.discard-page')}</Button>
          </Popconfirm>
        </Space>
      </WidgetEmpty>
    )
  }
  return (
    <WidgetEmpty
      description={t('app.blueprint.empty.none')}
    >
      <Button onClick={onStart} type='primary'>{t('app.blueprint.empty.start')}</Button>
    </WidgetEmpty>
  )
}

export default BlueprintEmptyState
