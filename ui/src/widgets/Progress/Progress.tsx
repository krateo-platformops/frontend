import { Progress as AntdProgress } from 'antd'

import { useLocale } from '../../i18n'
import { getColorCode } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'

import styles from './Progress.module.css'
import type { Progress as WidgetType } from './Progress.type'

export type ProgressWidgetData = WidgetType['spec']['widgetData']

// antd writes the readout as `${percent}%`, with a point whatever the language; the viewer's decimal mark is used, the digits as they are.
const percentText = (locale: string) => (percent?: number): string => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(percent ?? 0)}%`

const Progress = ({ uid, widgetData }: WidgetProps<ProgressWidgetData>) => {
  const locale = useLocale()
  const { description, label, percent, showInfo, size, status, steps, strokeColor, type } = widgetData
  const strokeHex = strokeColor ? getColorCode(strokeColor) : undefined
  // A finished or failed bar shows antd's check or cross, not text; a `format` of ours would replace it, so it is given only where antd writes the percent.
  const writesIcon = status === 'exception' || status === 'success' || (percent ?? 0) >= 100

  return (
    <div className={styles.progress}>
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
      {/* Petrol gauge readout: a strokeColor-tinted primary line (e.g. "Healthy · 100%
          converged") + a muted graphite secondary line (e.g. "all conditions True"),
          stacked under the indicator — mockup `.ring-label` / `.ring-sub`. */}
      {label && <div className={styles.label} style={{ color: strokeHex }}>{label}</div>}
      {description && <div className={styles.description}>{description}</div>}
    </div>
  )
}

export default Progress
