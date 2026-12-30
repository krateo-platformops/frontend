import dayjs, { type Dayjs } from 'dayjs'

import type { DatePicker as WidgetType } from './DatePicker.type'

type Picker = WidgetType['spec']['widgetData']['picker']

/** How each picker writes the period chosen: the calendar's own words, in no time zone. */
const STORED_FORMAT: Record<NonNullable<Picker>, string> = {
  date: 'YYYY-MM-DD',
  month: 'YYYY-MM',
  quarter: 'YYYY-MM-DD',
  week: 'YYYY-MM-DD',
  year: 'YYYY',
}

/**
 * What the form holds for the chosen day, month or year: "2027-02-10", "2027-02", "2027". Not a moment in UTC: midnight of 10
 * February in Rome is still 9 February in UTC, so a moment would say the day before (and the month or the year before, on the first).
 * Nothing chosen, nothing held.
 */
export const toStoredDate = (value: Dayjs | null | undefined, picker: Picker): string | undefined =>
  (value && value.isValid() ? value.format(STORED_FORMAT[picker ?? 'date']) : undefined)

/** The value the calendar shows for what the form holds: a date written by this widget, or any ISO date or moment it was given. */
export const fromStoredDate = (value: unknown): Dayjs | undefined => {
  if (dayjs.isDayjs(value)) { return value }
  if (typeof value !== 'string' || value === '') { return undefined }
  const parsed = dayjs(value)
  return parsed.isValid() ? parsed : undefined
}
