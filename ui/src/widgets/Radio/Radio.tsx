import { Form, Radio as AntdRadio } from 'antd'

import type { WidgetProps } from '../../types/Widget'
import { RadioCardsInput } from '../Form/choiceControls'
import { useRegisterFieldLabel } from '../Form/useRegisterFieldLabel'

import type { Radio as WidgetType } from './Radio.type'

export type RadioWidgetData = WidgetType['spec']['widgetData']

/**
 * Faithful wrapper of antd `Radio.Group` as a form control: a `Form.Item` bound
 * by `name` around the radio group, meant to live inside a `Form` widget context.
 *
 * An option that carries a `description` or a `warning` makes the group radio cards (the choice's
 * consequence is read before it is made, as in the Form's own choices with meaning); with neither on
 * any option it is the antd group it always was, `optionType` and `buttonStyle` included.
 */
const Radio = ({ uid, widgetData }: WidgetProps<RadioWidgetData>) => {
  const { buttonStyle, defaultValue, disabled, label, name, optionType, options = [], required, size } = widgetData
  useRegisterFieldLabel(widgetData.name, widgetData.label)
  const cards = options.some((opt) => opt.description || opt.warning)

  return (
    <Form.Item
      initialValue={defaultValue}
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: `${label ?? name} is required`, required: true }] : undefined}
    >
      {cards
        ? (
          <RadioCardsInput
            label={label ?? name}
            options={options.map((opt) => ({ description: opt.description, disabled: opt.disabled || disabled, label: opt.label ?? opt.value, value: opt.value, warning: opt.warning }))}
          />
        )
        : (
          <AntdRadio.Group
            buttonStyle={buttonStyle}
            disabled={disabled}
            optionType={optionType}
            options={options.map((opt) => ({ disabled: opt.disabled, label: opt.label ?? opt.value, value: opt.value }))}
            size={size}
          />
        )}
    </Form.Item>
  )
}

export default Radio
