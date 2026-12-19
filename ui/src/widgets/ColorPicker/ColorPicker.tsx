import { ColorPicker as AntdColorPicker, Form } from 'antd'

import type { WidgetProps } from '../../types/Widget'
import { useRegisterFieldLabel } from '../Form/useRegisterFieldLabel'

import type { ColorPicker as WidgetType } from './ColorPicker.type'

export type ColorPickerWidgetData = WidgetType['spec']['widgetData']

interface ColorControlProps {
  allowClear?: boolean
  disabled?: boolean
  onChange?: (value: string) => void
  placeholder?: string
  showText?: boolean
  size?: 'large' | 'middle' | 'small'
  value?: string
}

/**
 * The control `Form.Item` injects `value` / `onChange` into. The field holds a hex STRING, and an
 * empty string when no colour is set: antd's own value is a Color object, which would reach the
 * Form's values (and the write built from them) as an object.
 */
const ColorControl = ({ allowClear, disabled, onChange, placeholder, showText, size, value }: ColorControlProps) => (
  <AntdColorPicker
    allowClear={allowClear}
    disabled={disabled}
    disabledAlpha
    format='hex'
    onChange={(color) => { onChange?.(color.toHexString()) }}
    onClear={() => { onChange?.('') }}
    // antd writes "Transparent" for no value; an empty field here means "not set", so it says the
    // placeholder (or nothing). A set colour is written as antd writes it, its hex.
    showText={(showText ?? true) ? (color) => (value ? color.toHexString() : (placeholder ?? '')) : false}
    size={size}
    value={value || null}
  />
)

/**
 * Faithful wrapper of antd `ColorPicker` as a form control: a `Form.Item` bound by `name`, meant to
 * live inside a `Form` widget context. The value is a hex string.
 */
const ColorPicker = ({ uid, widgetData }: WidgetProps<ColorPickerWidgetData>) => {
  const { allowClear, defaultValue, disabled, label, name, placeholder, required, showText, size } = widgetData
  useRegisterFieldLabel(widgetData.name, widgetData.label)

  return (
    <Form.Item
      initialValue={defaultValue}
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: `${label ?? name} is required`, required: true }] : undefined}
    >
      <ColorControl allowClear={allowClear} disabled={disabled} placeholder={placeholder} showText={showText} size={size} />
    </Form.Item>
  )
}

export default ColorPicker
