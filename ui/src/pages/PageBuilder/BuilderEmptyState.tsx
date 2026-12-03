/**
 * What the portal builder shows when nothing it can edit is open.
 *
 * Either no draft at all — say how to start one — or the draft this thread holds is a CHART: not a
 * fake canvas and not silence, but a sentence naming it, because this surface has no business
 * rewriting a blueprint. And a way out: one store holds one draft, so a parked chart blocks every
 * page start until it is discarded, and a builder that only said so would leave the person to
 * find the drawer that can.
 */
import { Button, Popconfirm } from 'antd'

import { dismissButtonProps } from '../../components/DismissButton'
import { WidgetEmpty } from '../../components/WidgetStates'
import { useTranslation } from '../../i18n'

export const BuilderEmptyState = ({ onDiscard, onStart, parkedBlueprint }: {
  onDiscard: () => void
  onStart: () => void
  parkedBlueprint: boolean
}) => {
  const { t } = useTranslation()
  if (parkedBlueprint) {
    return (
      <WidgetEmpty
        description={t('app.page.empty.parked')}
      >
        <Popconfirm cancelButtonProps={dismissButtonProps} cancelText={t('app.blueprint.empty.keep')}
          okButtonProps={{ danger: true }}
          okText={t('app.blueprint.empty.discard')}
          onConfirm={onDiscard}
          title={t('app.page.empty.discard-title')}
        >
          <Button danger>{t('app.page.empty.discard-blueprint')}</Button>
        </Popconfirm>
      </WidgetEmpty>
    )
  }
  return (
    <WidgetEmpty
      description={t('app.page.empty.none')}
    >
      <Button onClick={onStart} type='primary'>{t('app.page.empty.start')}</Button>
    </WidgetEmpty>
  )
}
