import { DatePicker as AntdDatePicker, Form } from 'antd'
import type { Dayjs } from 'dayjs'
import type { KeyboardEvent } from 'react'

import type { WidgetProps } from '../../types/Widget'
import { useRegisterFieldLabel } from '../Form/useRegisterFieldLabel'

import type { DatePicker as WidgetType } from './DatePicker.type'
import { fromStoredDate, toStoredDate } from './datePickerValue'

export type DatePickerWidgetData = WidgetType['spec']['widgetData']

/**
 * Faithful wrapper of antd `DatePicker` as a form control. The form holds the period chosen as the calendar writes it ("2027-02-10",
 * "2027-02" with `picker: month`, "2027" with `picker: year`; datePickerValue.ts), not antd's Day.js value: that one would be sent as a
 * moment in UTC, a day early east of UTC. `defaultValue` and the Form's initial values may be any ISO date or moment.
 *
 * Enter in the field accepts the typed date (antd closes the calendar on it) and does not go on to submit the form.
 */
const keepEnter = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key === 'Enter') { event.preventDefault() }
}

const DatePicker = ({ uid, widgetData }: WidgetProps<DatePickerWidgetData>) => {
  const { defaultValue, disabled, format, label, name, picker, placeholder, required, size } = widgetData
  useRegisterFieldLabel(widgetData.name, widgetData.label)

  return (
    <Form.Item
      getValueFromEvent={(value: Dayjs | null) => toStoredDate(value, picker)}
      getValueProps={(value: unknown) => ({ value: fromStoredDate(value) })}
      initialValue={toStoredDate(fromStoredDate(defaultValue), picker)}
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: `${label ?? name} is required`, required: true }] : undefined}
    >
      <AntdDatePicker
        disabled={disabled}
        format={format}
        onKeyDown={keepEnter}
        picker={picker}
        placeholder={placeholder}
        size={size}
        style={{ width: '100%' }}
      />
    </Form.Item>
  )
}

export default DatePicker
