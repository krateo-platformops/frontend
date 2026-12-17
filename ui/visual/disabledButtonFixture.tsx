import { ReloadOutlined } from '@ant-design/icons'
import { Button, Space } from 'antd'

import ButtonWidget from '../src/widgets/Button/Button'

import type { Fixtures } from './harness'

/**
 * `?fixture=disabled-button`: every disabled Button the widget set draws, primary and default, with and
 * without an icon, as the Button widget (its FontAwesome icon), as the Button widget with a note (a `tooltip`: it rides on a wrapper) and as a plain antd Button
 * (what a Form's submit is), on the page ground. disabledButton.spec.ts reads what the browser paints.
 */
const disabledCell = (kind: 'noted' | 'plain' | 'widget', type: 'default' | 'primary', icon: boolean) => {
  const label = `${kind} ${type} ${icon ? 'icon' : 'no icon'}`
  return kind !== 'plain'
    ? (
      <ButtonWidget
        key={label}
        resourcesRefs={{ items: [] }}
        uid={label}
        widget={{} as never}
        widgetData={{ actions: {}, clickActionId: 'none', disabled: true, ...(icon ? { icon: 'fa-plus' } : {}), label, ...(kind === 'noted' ? { tooltip: 'The controller is not running.' } : {}), type }}
      />
    )
    : <Button disabled icon={icon ? <ReloadOutlined /> : undefined} key={label} type={type}>{label}</Button>
}
export const disabledButton = () => (
  <Space data-testid='ground' orientation='vertical' size='middle'>
    {(['widget', 'noted', 'plain'] as const).map((kind) => (
      <Space key={kind} wrap>
        {(['primary', 'default'] as const).flatMap((type) => [false, true].map((icon) => disabledCell(kind, type, icon)))}
      </Space>
    ))}
  </Space>
)

export const fixtures: Fixtures = {
  'disabled-button': disabledButton,
}
