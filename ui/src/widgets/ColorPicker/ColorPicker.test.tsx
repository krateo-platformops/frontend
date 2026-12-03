// @vitest-environment jsdom
/**
 * ColorPicker — a Form control that holds a hex STRING.
 */
import { fireEvent, render, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import ColorPicker, { type ColorPickerWidgetData } from './ColorPicker'

const picker = (widgetData: ColorPickerWidgetData) => <ColorPicker {...({ uid: 'u', widgetData } as unknown as WidgetProps<ColorPickerWidgetData>)} />

const mount = (widgetData: ColorPickerWidgetData, initialValues: Record<string, unknown> = {}) => {
  const onFinish = vi.fn()
  let formRef: ReturnType<typeof Form.useForm>[0] | undefined
  const Host = () => {
    const [form] = Form.useForm()
    formRef = form
    return <Form form={form} initialValues={initialValues} onFinish={onFinish}>{picker(widgetData)}</Form>
  }
  const view = render(<Host />)
  return { ...view, form: () => formRef!, onFinish }
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

afterEach(() => { document.body.innerHTML = '' })

describe('ColorPicker: an empty field', () => {
  it('writes the placeholder, never antd\'s "Transparent"', () => {
    const { container } = mount({ name: 'colour', placeholder: 'Default' })

    expect(container.textContent).toContain('Default')
    expect(container.textContent).not.toContain('Transparent')
  })

  it('writes nothing without a placeholder, and still not "Transparent"', () => {
    const { container } = mount({ label: 'Colour', name: 'colour' })

    expect(container.textContent).toBe('Colour')
  })

  it('CONTROL: a set colour writes its hex, not the placeholder', () => {
    const { container } = mount({ name: 'colour', placeholder: 'Default' }, { colour: '#1668dc' })

    expect(container.textContent?.toLowerCase()).toContain('#1668dc')
    expect(container.textContent).not.toContain('Default')
  })

  it('CONTROL: showText false writes no text at all', () => {
    const { container } = mount({ name: 'colour', placeholder: 'Default', showText: false }, { colour: '#1668dc' })

    expect(container.textContent).toBe('')
  })
})

describe('ColorPicker', () => {
  it('shows the Form\'s value, labelled, and leaves it a string', () => {
    const { container, form } = mount({ label: 'Primary colour', name: 'colour' }, { colour: '#1668dc' })

    expect(container.textContent).toContain('Primary colour')
    expect(container.textContent?.toLowerCase()).toContain('#1668dc')
    expect(form().getFieldValue('colour')).toBe('#1668dc')
  })

  it('takes its default from defaultValue', () => {
    const { form } = mount({ defaultValue: '#0b6e99', name: 'colour' })
    expect(form().getFieldValue('colour')).toBe('#0b6e99')
  })

  it('writes a hex string, not a Color object, when the person picks a colour', async () => {
    const { container, form } = mount({ name: 'colour' }, { colour: '#1668dc' })
    fireEvent.click(container.querySelector('.ant-color-picker-trigger')!)
    const hexInput = await waitFor(() => {
      const found = document.querySelector<HTMLInputElement>('.ant-color-picker-hex-input input')
      expect(found).not.toBeNull()
      return found!
    })
    fireEvent.change(hexInput, { target: { value: 'ff8800' } })

    await waitFor(() => { expect(form().getFieldValue('colour')).toBe('#ff8800') })
    expect(typeof form().getFieldValue('colour')).toBe('string')
  })

  it('writes an empty string when the colour is cleared, and shows no colour', async () => {
    const { container, form } = mount({ allowClear: true, name: 'colour' }, { colour: '#1668dc' })
    fireEvent.click(container.querySelector('.ant-color-picker-trigger')!)
    const clear = await waitFor(() => {
      const found = document.querySelector('.ant-color-picker-clear')
      expect(found).not.toBeNull()
      return found!
    })
    fireEvent.click(clear)

    await waitFor(() => { expect(form().getFieldValue('colour')).toBe('') })
    expect(container.textContent?.toLowerCase()).not.toContain('#1668dc')
  })

  it('CONTROL: without allowClear there is nothing to clear with', async () => {
    const { container } = mount({ name: 'colour' }, { colour: '#1668dc' })
    fireEvent.click(container.querySelector('.ant-color-picker-trigger')!)
    await waitFor(() => { expect(document.querySelector('.ant-color-picker-hex-input')).not.toBeNull() })
    expect(document.querySelector('.ant-color-picker-clear')).toBeNull()
  })

  it('requires a value when required', async () => {
    const { container, onFinish } = mount({ label: 'Primary colour', name: 'colour', required: true })
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => { expect(container.textContent).toContain('Primary colour is required') })
    expect(onFinish).not.toHaveBeenCalled()
  })
})
