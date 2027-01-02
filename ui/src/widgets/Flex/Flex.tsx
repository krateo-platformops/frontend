import { Flex as AntdFlex } from 'antd'

import { HideWhenEmptyFrame, useHideWhenEmpty } from '../../components/ChildReport'
import RefChild from '../../components/RefChild'
import { ItemExtrasProvider } from '../../context/WidgetExtrasContext'
import { useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { writtenExtras } from '../../utils/writtenExtras'

import type { Flex as WidgetType } from './Flex.type'
import { QueryDefaults } from './QueryDefaults'

export type FlexWidgetData = WidgetType['spec']['widgetData']

const Flex = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<FlexWidgetData>) => {
  const { t } = useTranslation()
  const { align, ariaLabel, gap, hideWhenEmpty, hideWhenEmptyDecidedBy, items = [], justify, queryDefaults, role, vertical, wrap } = widgetData
  // `hideWhenEmptyDecidedBy`: when set, only the entries it names decide; the others report to no registry and are not expected by it.
  const counts = (resourceRefId: string) => !!hideWhenEmpty && (hideWhenEmptyDecidedBy?.includes(resourceRefId) ?? true)
  const { registry, verdict } = useHideWhenEmpty(!!hideWhenEmpty, items.filter(({ resourceRefId }) => counts(resourceRefId)).length, !!hideWhenEmptyDecidedBy)

  // A Flex with no items renders NOTHING, not an empty box: a parent Flex's `gap` is applied
  // between children, so an empty child still opened a gap (e.g. an incident page slot whose
  // RESTAction found no Zendesk request added 16px of blank space). EXCEPT a Flex with a `role`: a
  // `status` live region must be in the DOM BEFORE its content arrives, or a screen reader never
  // announces it, and a named landmark is navigable even when empty.
  if (!items.length && !role) { return null }

  // `role` / `ariaLabel` name the Flex for assistive technology: a filter bar as a `search`
  // landmark, a result count as a `status` live region. Absent, React writes neither attribute, so
  // a Flex that sets neither renders exactly the DOM it always did (Flex.unchanged.test.tsx).
  return (
    <HideWhenEmptyFrame enabled={!!hideWhenEmpty} verdict={verdict}>
      <AntdFlex align={align} aria-label={ariaLabel} gap={gap} justify={justify} key={uid} role={role} vertical={vertical} wrap={wrap}>
        {queryDefaults?.length ? <QueryDefaults defaults={queryDefaults} /> : null}
        {items.map(({ extras, resourceRefId, skeleton }, index) => {
          const key = `${uid}-${index}`
          const child = (
            <RefChild
              deniedRefIds={deniedRefIds} failedRefs={failedRefs}
              key={key}
              label={t('app.widgets.noun.item')}
              registry={counts(resourceRefId) ? registry : undefined}
              resourceRefId={resourceRefId}
              resourcesRefs={resourcesRefs}
              skeleton={skeleton}
            />
          )
          // `extras`: what this entry hands the child's own read and every read below it. An entry without any is drawn as it always was.
          const handed = writtenExtras(extras)
          return handed ? <ItemExtrasProvider extras={handed} key={key}>{child}</ItemExtrasProvider> : child
        })}
      </AntdFlex>
    </HideWhenEmptyFrame>
  )
}

export default Flex
