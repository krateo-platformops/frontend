import { Badge, Progress as AntdProgress } from 'antd'

import { useLocale } from '../../i18n'
import { getColorCode } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'

import styles from './Progress.module.css'
import type { Progress as WidgetType } from './Progress.type'

export type ProgressWidgetData = WidgetType['spec']['widgetData']

// antd writes the readout as `${percent}%`, with a point whatever the language; the viewer's decimal mark is used, the digits as they are.
const percentText = (locale: string) => (percent?: number): string => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(percent ?? 0)}%`

type Segment = NonNullable<ProgressWidgetData['segments']>[number]

/**
 * `segments`: a line in parts. One track, each segment filling its `percent` of it in its colour; the legend under it, left-aligned,
 * writes every segment's `label` after a dot in its colour (antd Badge), so the bar's meaning is words, not colour alone. The bar is
 * hidden from a screen reader (the legend is the text) and each part names itself on hover.
 */
const Segments = ({ segments }: { segments: readonly Segment[] }) => {
  let used = 0
  return (
    <div className={styles.segments}>
      <div aria-hidden className={styles.track}>
        {segments.map((segment, index) => {
          const share = Math.round(Math.max(0, Math.min(segment.percent, 100 - used)) * 100) / 100
          used += share
          return <span className={styles.segment} key={index} style={{ background: getColorCode(segment.color), width: `${share}%` }} title={segment.label} />
        })}
      </div>
      <ul className={styles.legend}>
        {segments.map((segment, index) => <li key={index}><Badge color={getColorCode(segment.color)} text={segment.label} /></li>)}
      </ul>
    </div>
  )
}

const Progress = ({ uid, widgetData }: WidgetProps<ProgressWidgetData>) => {
  const locale = useLocale()
  const { description, label, percent, segments, showInfo, size, status, steps, strokeColor, type } = widgetData
  const strokeHex = strokeColor ? getColorCode(strokeColor) : undefined
  // A finished or failed bar shows antd's check or cross, not text; a `format` of ours would replace it, so it is given only where antd writes the percent.
  const writesIcon = status === 'exception' || status === 'success' || (percent ?? 0) >= 100

  return (
    <div className={styles.progress}>
      {segments?.length ? <Segments segments={segments} /> : (
        <AntdProgress
          format={writesIcon ? undefined : percentText(locale)}
          key={uid}
          percent={percent}
          showInfo={showInfo}
          size={size}
          status={status}
          steps={steps}
          strokeColor={strokeHex}
          type={type}
        />
      )}
      {/* Petrol gauge readout: a strokeColor-tinted primary line (e.g. "Healthy · 100%
          converged") + a muted graphite secondary line (e.g. "all conditions True"),
          stacked under the indicator — mockup `.ring-label` / `.ring-sub`. */}
      {label && <div className={styles.label} style={{ color: strokeHex }}>{label}</div>}
      {description && <div className={styles.description}>{description}</div>}
    </div>
  )
}

export default Progress
