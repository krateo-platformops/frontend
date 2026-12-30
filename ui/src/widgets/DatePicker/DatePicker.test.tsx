// @vitest-environment jsdom
/**
 * The DatePicker holds the day, month or year chosen as the calendar writes it, in no time zone (#1527), and Enter in its field accepts
 * the typed date without submitting the form around it (#1547).
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { Form, type FormInstance } from 'antd'
import dayjs from 'dayjs'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import DatePicker, { type DatePickerWidgetData } from './DatePicker'
import { fromStoredDate, toStoredDate } from './datePickerValue'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

describe('the value a DatePicker holds', () => {
  it('is the day chosen, not the UTC moment of its midnight', () => {
    // Midnight of 10 February where the person is: east of UTC, its UTC moment is still 9 February.
    expect(toStoredDate(dayjs('2027-02-10'), 'date')).toBe('2027-02-10')
    expect(toStoredDate(dayjs('2027-02-10'), undefined)).toBe('2027-02-10')
  })
  it('is the month or the year chosen, with `picker: month` or `year`', () => {
    expect(toStoredDate(dayjs('2027-02-01'), 'month')).toBe('2027-02')
    expect(toStoredDate(dayjs('2027-01-01'), 'year')).toBe('2027')
  })
  it('is nothing when nothing is chosen', () => {
    expect(toStoredDate(null, 'date')).toBeUndefined()
    expect(toStoredDate(undefined, 'month')).toBeUndefined()
  })
  it('is read back for the calendar from what this widget writes and from any ISO date or moment', () => {
    expect(fromStoredDate('2027-02-10')?.format('YYYY-MM-DD')).toBe('2027-02-10')
    expect(fromStoredDate('2027-02')?.format('YYYY-MM')).toBe('2027-02')
    expect(fromStoredDate('2027')?.format('YYYY')).toBe('2027')
    expect(fromStoredDate('2027-02-10T12:00:00.000Z')?.isValid()).toBe(true)
    expect(fromStoredDate('')).toBeUndefined()
    expect(fromStoredDate('not a date')).toBeUndefined()
    expect(fromStoredDate(7)).toBeUndefined()
  })
})

const mount = (widgetData: Partial<DatePickerWidgetData>) => {
  let form: FormInstance | undefined
  const Host = () => {
    const [instance] = Form.useForm()
    form = instance
    return (
      <Form form={instance}>
        <DatePicker resourcesRefs={{ items: [] }} uid='d' widgetData={{ label: 'Until', name: 'until', ...widgetData }} />
      </Form>
    )
  }
  const view = render(<Host />)
  return { ...view, form: () => form! }
}

describe('DatePicker in a form', () => {
  it('holds its default as the day, whatever moment the author wrote', () => {
    const { form } = mount({ defaultValue: '2027-02-10' })
    expect(form().getFieldValue('until')).toBe('2027-02-10')
  })
  it('holds a month as the month, with `picker: month`', () => {
    const { form } = mount({ defaultValue: '2027-02-01', picker: 'month' })
    expect(form().getFieldValue('until')).toBe('2027-02')
  })
  it('holds a typed date as the day once Enter accepts it', async () => {
    const { container, form } = mount({ format: 'YYYY-MM-DD' })
    const input = container.querySelector('input')!
    fireEvent.mouseDown(input)
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '2027-02-10' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => { expect(form().getFieldValue('until')).toBe('2027-02-10') })
  })
  it('keeps the Enter that accepts a date from submitting the form', () => {
    const { container } = mount({})
    const input = container.querySelector('input')!
    // fireEvent returns false when a handler prevented the default: the browser's implicit submit of the form.
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false)
    expect(fireEvent.keyDown(input, { key: 'a' })).toBe(true)
  })
})
