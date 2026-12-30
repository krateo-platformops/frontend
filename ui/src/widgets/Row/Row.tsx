// T2 opt-out: antd's Grid exposes no component tokens to theme; spacing is the `gutter` prop below
import { Col as AntdColumn, Row as AntdRow } from 'antd'

import { HideWhenEmptyFrame, useHideWhenEmpty } from '../../components/ChildReport'
import RefChild, { refChildState } from '../../components/RefChild'
import { useTranslation } from '../../i18n'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'

import styles from './Row.module.css'
import type { Row as WidgetType } from './Row.type'

export type RowWidgetData = WidgetType['spec']['widgetData']

const justifyContentMap: Record<
  NonNullable<RowWidgetData['items'][number]['alignment']>,
  React.CSSProperties['justifyContent']
> = {
  center: 'center',
  left: 'flex-start',
  right: 'flex-end',
}

const Row = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<RowWidgetData>) => {
  const { t } = useTranslation()
  const { alignment, hideWhenEmpty, hideWhenEmptyDecidedBy, items } = widgetData

  // X8 — layout maths runs on the children that SURVIVE, not the ones declared. A denied ref
  // drops its whole column below, so counting it left dead grid space: four items with one
  // denial rendered three span-6 columns — 18 of 24 units — and a hole on the right, instead
  // of three span-8 columns filling the row.
  //
  // A DANGLING ref still counts. X4 deliberately kept its column so the grid does not reflow
  // around the visible error Result, so only denials are dropped here.
  //
  // The authored index is threaded through instead of using the filtered position, and that is
  // load-bearing rather than style: the keys below are index-derived, so renumbering them when
  // a denial appears would remount every surviving WidgetRenderer. A remount is a refetch, and
  // for a Form child a refetch wipes the user's dirty state.
  const visibleItems = items
    .map((item, index) => ({ index, item }))
    .filter(({ item }) => !['denied', 'repeat'].includes(refChildState(item.resourceRefId, resourcesRefs, deniedRefIds, failedRefs)))

  // `hideWhenEmptyDecidedBy`: when set, only the entries it names decide; the others report to no registry and are not expected by it.
  const counts = (resourceRefId: string) => !!hideWhenEmpty && (hideWhenEmptyDecidedBy?.includes(resourceRefId) ?? true)
  const { registry, verdict } = useHideWhenEmpty(!!hideWhenEmpty, visibleItems.filter(({ item }) => counts(item.resourceRefId)).length, !!hideWhenEmptyDecidedBy)

  // A Row with nothing to show is not there. It rendered an empty `<div>` all the same, and inside a
  // vertical Flex that is one more gap on the page. A Row whose `items` a template resolves to `[]`
  // — the composition detail page's topology, for a composition without an architecture — is how a
  // section is hidden, and one whose every child is denied reads as absence (X2), not as a hole.
  if (visibleItems.length === 0) {
    return null
  }

  const defaultSize = Math.floor(24 / visibleItems.length) || 24

  return (
    <HideWhenEmptyFrame enabled={!!hideWhenEmpty} verdict={verdict}>
      <div className={styles.row}>
        <AntdRow
        // Default to 'stretch' so columns fill the row height and sibling cards stay
        // equal-height when one wraps to an extra line (e.g. the dashboard stat cards
        // once the Agentiko rail narrows the content). Matches the `.ant-row > div > *
        // { height: 100% }` rule in Row.module.css; an explicit `alignment` still wins.
          align={alignment ?? 'stretch'}
          gutter={[spacing.md, spacing.md]}
          key={uid}
          wrap
        >
          {visibleItems
            .map(({ index, item: { alignment, lg, md, resourceRefId, size, skeleton, sm, xl, xs, xxl } }) => {
              return (
              // `size` is the base span; the optional xs/sm/md/lg/xl/xxl overrides let a row reflow
              // responsively (e.g. when the Agentiko rail narrows the content column).
                <AntdColumn
                  key={`${uid}-col-${index}`}
                  lg={lg}
                  md={md}
                  sm={sm}
                  span={size ?? defaultSize}
                  style={{
                    display: alignment ? 'flex' : undefined,
                    justifyContent: alignment ? justifyContentMap[alignment] : undefined,
                  }}
                  xl={xl}
                  xs={xs}
                  xxl={xxl}
                >
                  <RefChild
                    deniedRefIds={deniedRefIds} failedRefs={failedRefs}
                    key={`${uid}-${index}`}
                    label={t('app.widgets.noun.column')}
                    registry={counts(resourceRefId) ? registry : undefined}
                    resourceRefId={resourceRefId}
                    resourcesRefs={resourcesRefs}
                    skeleton={skeleton}
                  />
                </AntdColumn>
              )
            })
          }
        </AntdRow>
      </div>
    </HideWhenEmptyFrame>
  )
}

export default Row
