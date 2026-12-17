import { Dropdown, Select } from 'antd'

import type { Fixtures } from './harness'

/**
 * `?fixture=select-open`: an antd Select opened on its selected option (which the keys are also on, as an opened Select starts), and a
 * Dropdown menu with a selected item. selectOpen.spec.ts reads the fill of the selected entry: the design system's selection tint, not antd's
 * derivation from the primary.
 */
export const selectOpen = () => (
  <div style={{ height: 300, width: 520 }}>
    <Select
      defaultOpen
      defaultValue='none'
      getPopupContainer={(node: HTMLElement) => node.parentElement as HTMLElement}
      options={[{ label: 'None', value: 'none' }, { label: 'Developer (devs)', value: 'devs' }, { label: 'admins: not full administrator', value: 'admins' }]}
      style={{ width: 360 }}
    />
    <div style={{ marginTop: 160 }}>
      <Dropdown menu={{ items: [{ key: 'a', label: 'Newest first' }, { key: 'b', label: 'Oldest first' }], selectable: true, selectedKeys: ['a'] }} open>
        <span data-testid='menu-anchor'>Sort</span>
      </Dropdown>
    </div>
  </div>
)

export const fixtures: Fixtures = {
  'select-open': selectOpen,
}
