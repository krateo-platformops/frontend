/**
 * What the Controller Builder shows when there is no controller for it to edit (T8, frontend#412).
 *
 * TWO CASES, as the Blueprint Builder's:
 *   - Nothing is held: say so, and offer Start.
 *   - Another builder's draft is held. One store holds one draft, so this builder cannot start a
 *     controller while it is there — and it never reads a chart or a page as a controller. The draft is
 *     PARKED: named by its kind, with the way to the builder that edits it, and a way to discard it.
 */
import { Button, Popconfirm, Space } from 'antd'
import { Link } from 'react-router'

import { findBuilderOf } from '../../builders/builderRegistry'
import { findDraftKindPlugin } from '../../builders/draftKinds'
import { draftNoun, sentenceCase } from '../../builders/draftNoun'
import { dismissButtonProps } from '../../components/DismissButton'
import { WidgetEmpty } from '../../components/WidgetStates'
import { t, useTranslation } from '../../i18n'

/** The English value, for callers that compare against it; the state reads the catalog. */
export const controllerEmpty = (): string => t('app.controller.empty.none')

export const ControllerEmptyState = ({ builder, held, onDiscard, onStart, parked }: {
  /** This page's Builder label. */
  builder: string
  /** The kind of the draft that is held, when one is. */
  held: string | null
  onDiscard: () => void
  onStart: () => void
  parked: boolean
}) => {
  const { t } = useTranslation()
  if (parked) {
    const owner = findBuilderOf(held)
    const plugin = findDraftKindPlugin(held)
    const artifact = plugin ? draftNoun(plugin, 'artifact') : t('app.controller.empty.another-builder')
    return (
      <WidgetEmpty
        description={t('app.controller.empty.parked', { artifact: sentenceCase(artifact), builder, hasOwner: owner ? 'yes' : 'no', owner: owner?.label ?? '' })}
      >
        <Space wrap>
          {/* Client-side: the held draft lives in this tab's memory, and a full load would drop it. */}
          {owner ? <Link to={owner.route}>{t('app.controller.empty.open-owner', { owner: owner.label })}</Link> : null}
          <Popconfirm cancelButtonProps={dismissButtonProps} cancelText={t('app.blueprint.empty.keep')} okButtonProps={{ danger: true }} okText={t('app.blueprint.empty.discard')} onConfirm={onDiscard} title={t('app.controller.empty.discard-title')}>
            <Button danger>{t('app.controller.empty.discard')}</Button>
          </Popconfirm>
        </Space>
      </WidgetEmpty>
    )
  }
  return (
    <WidgetEmpty description={t('app.controller.empty.none')}>
      <Button onClick={onStart} type='primary'>{t('app.controller.empty.start')}</Button>
    </WidgetEmpty>
  )
}

export default ControllerEmptyState
