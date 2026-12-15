// T2 opt-out: antd's Grid exposes no component tokens to theme; the parent Row's gutter spaces it
import { Col as AntdCol } from 'antd'

import RefChild from '../../components/RefChild'
import { useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import styles from './Col.module.css'
import type { Col as WidgetType } from './Col.type'

export type ColWidgetData = WidgetType['spec']['widgetData']

const Col = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<ColWidgetData>) => {
  const { t } = useTranslation()
  const { flex, items = [], lg, md, offset, order, sm, span, xl, xs, xxl } = widgetData
  // antd `span`, with back-compat for the legacy `size`.
  const colSpan = span ?? (widgetData as { size?: number }).size

  if (colSpan === 0) {
    return null
  }

  return (
    <AntdCol className={styles.column} flex={flex} key={uid} lg={lg} md={md} offset={offset} order={order} sm={sm} span={colSpan} xl={xl} xs={xs} xxl={xxl}>
      {items.map(({ resourceRefId }, index) => (
        <RefChild
          deniedRefIds={deniedRefIds} failedRefs={failedRefs}
          key={`${uid}-${index}`}
          label={t('app.widgets.noun.item')}
          resourceRefId={resourceRefId}
          resourcesRefs={resourcesRefs}
        />
      ))}
    </AntdCol>
  )
}

export default Col
