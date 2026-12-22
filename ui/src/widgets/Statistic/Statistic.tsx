import { Statistic as AntdStatistic } from 'antd'

import TimeText from '../../components/TimeText'
import { useLocale } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { toInstant } from '../../utils/dateFormat'

import styles from './Statistic.module.css'
import type { Statistic as WidgetType } from './Statistic.type'

export type StatisticWidgetData = WidgetType['spec']['widgetData']

// antd draws a value as a number only when it is one (its own test, antd/es/statistic/Number.js); anything else it prints as the
// text it is. A text value gets its own, smaller size (Statistic.module.css `.textValue`) so a word fits its tile.
// A figure is a value with no letter in it: digits with signs, spaces, "/", "%" or a unit symbol keep the numeral size.
const isTextValue = (value: unknown): boolean => typeof value === 'string' && /\p{L}/u.test(value)

// The group and decimal separators of a locale, as its own number format writes them (a million is used so a locale that only groups
// from five digits still shows its group mark). antd's Statistic writes figures with a comma and a point unless told otherwise.
const separatorsOf = (locale: string) => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1_000_000.5)
  return { decimalSeparator: parts.find((part) => part.type === 'decimal')?.value ?? '.', groupSeparator: parts.find((part) => part.type === 'group')?.value ?? ',' }
}

// The time left, "54:12", or "1:04:12" from an hour up. antd's Timer redraws it every second.
const countdownFormat = (endsAt: number) => (endsAt - Date.now() >= 3_600_000 ? 'H:mm:ss' : 'mm:ss')

const Statistic = ({ uid, widgetData: { countdownTo, format, numberValue, ...fields } }: WidgetProps<StatisticWidgetData>) => {
  // `numberValue`: the value as a number with decimals, where `value` takes an integer or a string; it stands in for `value` when set.
  const widgetData = typeof numberValue === 'number' && Number.isFinite(numberValue) ? { ...fields, value: numberValue } : fields
  const separators = separatorsOf(useLocale())
  // Distinguish a GENUINE computed value (including 0) from data-missing: null / undefined /
  // empty-string means the source produced nothing, so render a MUTED em-dash instead of a
  // bare blank that a viewer would read as a real zero. A genuine 0 still renders as "0".
  // `countdownTo`: the end time, as an ISO time; the time left ticks in the browser, so it is never a stale
  // jq-computed remainder in snowplow's cache. A value that is not a time falls through to `value`.
  const endsAt = countdownTo ? toInstant(countdownTo)?.getTime() : undefined
  if (endsAt !== undefined) {
    return (
      <AntdStatistic.Timer
        className={styles.statistic}
        format={countdownFormat(endsAt)}
        key={uid}
        prefix={widgetData.prefix}
        styles={{ content: widgetData.valueStyle }}
        suffix={widgetData.suffix}
        title={widgetData.title}
        type='countdown'
        value={endsAt}
      />
    )
  }

  const isMissing = widgetData.value === undefined || widgetData.value === null || widgetData.value === ''
  if (!isMissing) {
    // `format`: the value is an ISO time, written in its form in the browser (utils/dateFormat), full date on hover.
    const time = format && toInstant(widgetData.value) ? { formatter: () => <TimeText form={format} value={widgetData.value} /> } : {}
    return <AntdStatistic className={isTextValue(widgetData.value) ? `${styles.statistic} ${styles.textValue}` : styles.statistic} key={uid} {...separators} {...widgetData} {...time} />
  }

  return (
    <AntdStatistic
      {...widgetData}
      className={styles.statistic}
      key={uid}
      // Drop prefix/suffix so a "$—" or "—%" never frames the missing marker.
      prefix={undefined}
      suffix={undefined}
      value='—'
      valueStyle={{ ...(widgetData.valueStyle ?? {}), opacity: 0.45 }}
    />
  )
}

export default Statistic
