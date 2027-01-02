import { DatePicker, Grid } from 'antd'
import dayjs from 'dayjs'
import { useSearchParams } from 'react-router'

import { useAddressParams } from '../../hooks/useAddressParams'
import type { WidgetProps } from '../../types/Widget'

import styles from './RangePicker.module.css'
import type { RangePicker as WidgetType } from './RangePicker.type'

const { RangePicker: AntdRangePicker } = DatePicker

// On a phone the months are stacked (index.css), often too tall for either side of the field: antd then moves the calendar over
// the field, inside the window, instead of leaving part of it outside.
const COVER_WHEN_NEITHER_SIDE_FITS = { overflow: { adjustX: true, adjustY: true, shiftY: true } }

export type RangePickerWidgetData = WidgetType['spec']['widgetData']

/**
 * antd `DatePicker.RangePicker` bound to URL state (NOT a Form control). The selected
 * window lives in the `?from=&to=` query params as epoch seconds — the same URL→extras
 * channel the preset range chips use — so a data source (e.g. compositions-list) can
 * time-window server-side. Picking a custom range also stamps `range=custom` so the
 * preset chips de-select and their preset window yields to from/to; clearing removes all
 * three. With `queryParamFrom` and `queryParamTo` both set, the window is instead kept in those two
 * params, as RFC 3339 times, and `from`/`to`/`range` are left alone. The value is read back from the URL, so the control reflects deep links and
 * browser back/forward. Param names are fixed (`from`/`to`/`range`) to match the
 * server-side jq contract — they are behaviour, not configurable antd props.
 */
const RangePicker = ({ uid, widgetData }: WidgetProps<RangePickerWidgetData>) => {
  const { allowClear, disabled, format, placeholder, queryParamFrom, queryParamTo, size } = widgetData
  const [searchParams] = useSearchParams()
  const phone = Grid.useBreakpoint().sm === false
  const writeParams = useAddressParams()
  // Both names, or neither: one alone cannot hold a window, so the picker keeps its own params.
  const named = queryParamFrom && queryParamTo ? { from: queryParamFrom, to: queryParamTo } : undefined

  let value: [dayjs.Dayjs, dayjs.Dayjs] | null = null
  if (named) {
    const start = dayjs(searchParams.get(named.from) ?? '')
    const end = dayjs(searchParams.get(named.to) ?? '')
    value = start.isValid() && end.isValid() ? [start, end] : null
  } else {
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    // `from` and `to` are the picker's own dates only while `range` is `custom` (or absent). Another control on the page
    // (a Select, a Segmented) that writes a preset puts its own `range` beside them, and they are then the old dates.
    const range = searchParams.get('range')
    value = from && to && (range === null || range === 'custom') ? [dayjs.unix(Number(from)), dayjs.unix(Number(to))] : null
  }

  const onChange = (dates: [dayjs.Dayjs | null, dayjs.Dayjs | null] | null) => {
    writeParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (named) {
          if (dates?.[0] && dates[1]) {
            // `format()` with no pattern is RFC 3339 with the viewer's UTC offset.
            next.set(named.from, dates[0].startOf('day').format())
            next.set(named.to, dates[1].endOf('day').format())
          } else {
            next.delete(named.from)
            next.delete(named.to)
          }
        } else if (dates?.[0] && dates[1]) {
          next.set('range', 'custom')
          next.set('from', String(dates[0].startOf('day').unix()))
          next.set('to', String(dates[1].endOf('day').unix()))
        } else {
          next.delete('range')
          next.delete('from')
          next.delete('to')
        }

        return next
      },
      { replace: false }
    )
  }

  return (
    <AntdRangePicker
      allowClear={allowClear}
      className={styles.pill}
      disabled={disabled}
      format={format}
      key={uid}
      onChange={onChange}
      placeholder={placeholder as [string, string] | undefined}
      popupAlign={phone ? COVER_WHEN_NEITHER_SIDE_FITS : undefined}
      size={size}
      value={value}
    />
  )
}

export default RangePicker
