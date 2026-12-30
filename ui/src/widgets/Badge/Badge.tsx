import { Badge as AntdBadge } from 'antd'

import type { WidgetProps } from '../../types/Widget'

import styles from './Badge.module.css'
import type { Badge as WidgetType } from './Badge.type'

export type BadgeWidgetData = WidgetType['spec']['widgetData']

/**
 * A `count` with a `text` and no status dot: the number's pill, then the text beside it (frontend#1539). antd draws `text` only next
 * to a status dot; given both, it stretched the number's pill to the width of the text, touching it. With `status` or `dot` the text
 * stays the dot's label, as antd draws it.
 */
const Badge = ({ uid, widgetData }: WidgetProps<BadgeWidgetData>) => {
  const { text, ...rest } = widgetData
  if (rest.count !== undefined && !!text && !rest.status && !rest.dot) {
    return (
      <span className={styles.countWithText} key={uid}>
        <AntdBadge {...rest} />
        <span>{text}</span>
      </span>
    )
  }
  return <AntdBadge key={uid} {...widgetData} />
}

export default Badge
