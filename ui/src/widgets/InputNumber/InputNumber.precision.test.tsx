// @vitest-environment jsdom
/**
 * `precision: 0` takes whole numbers only (#1541): 2.5 typed is not what the form holds.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { Form, type FormInstance } from 'antd'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import InputNumber, { type InputNumberWidgetData } from './InputNumber'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const typeAndLeave = (widgetData: Partial<InputNumberWidgetData>, typed: string): unknown => {
  let form: FormInstance | undefined
  const Host = () => {
    const [instance] = Form.useForm()
    form = instance
    return (
      <Form form={instance}>
        <InputNumber resourcesRefs={{ items: [] }} uid='n' widgetData={{ label: 'Replicas', name: 'replicas', ...widgetData }} />
      </Form>
    )
  }
  const { container } = render(<Host />)
  const input = container.querySelector('input')!
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: typed } })
  fireEvent.blur(input)
  return form!.getFieldValue('replicas')
}

describe('InputNumber precision', () => {
  it('holds a whole number for 2.5 typed with `precision: 0`', () => {
    expect(typeAndLeave({ precision: 0 }, '2.5')).toBe(3)
  })
  it('holds 2.5 as typed without a `precision`', () => {
    expect(typeAndLeave({}, '2.5')).toBe(2.5)
  })
})
