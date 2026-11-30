import { ColorPicker as AntdColorPicker, Form } from 'antd'

import type { WidgetProps } from '../../types/Widget'

import type { ColorPicker as WidgetType } from './ColorPicker.type'

export type ColorPickerWidgetData = WidgetType['spec']['widgetData']

interface ColorControlProps {
  allowClear?: boolean
  disabled?: boolean
  onChange?: (value: string) => void
  showText?: boolean
  size?: 'large' | 'middle' | 'small'
  value?: string
}

/**
 * The control `Form.Item` injects `value` / `onChange` into. The field holds a hex STRING, and an
 * empty string when no colour is set: antd's own value is a Color object, which would reach the
 * Form's values (and the write built from them) as an object.
 */
const ColorControl = ({ allowClear, disabled, onChange, showText, size, value }: ColorControlProps) => (
  <AntdColorPicker
    allowClear={allowClear}
    disabled={disabled}
    disabledAlpha
    format='hex'
    onChange={(color) => { onChange?.(color.toHexString()) }}
    onClear={() => { onChange?.('') }}
    showText={showText ?? true}
    size={size}
    value={value || null}
  />
)

/**
 * Faithful wrapper of antd `ColorPicker` as a form control: a `Form.Item` bound by `name`, meant to
 * live inside a `Form` widget context. The value is a hex string.
 */
const ColorPicker = ({ uid, widgetData }: WidgetProps<ColorPickerWidgetData>) => {
  const { allowClear, defaultValue, disabled, label, name, required, showText, size } = widgetData

  return (
    <Form.Item
      initialValue={defaultValue}
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: `${label ?? name} is required`, required: true }] : undefined}
    >
      <ColorControl allowClear={allowClear} disabled={disabled} showText={showText} size={size} />
    </Form.Item>
  )
}

export default ColorPicker
