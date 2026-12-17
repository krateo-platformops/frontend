import { Dropdown, Select } from 'antd'

import SelectWidget from '../src/widgets/Select/Select'

/**
 * `?fixture=select-open`: an antd Select opened on its selected option (which the keys are also on, as an opened Select starts), and a
 * Dropdown menu with a selected item. selectOpen.spec.ts reads the fill of the selected entry: the design system's selection tint, not antd's
 * derivation from the primary.
 */
const open = () => (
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

/**
 * `?fixture=select-open&dir=row|column&width=<n>`: a multi-select Select (URL-bound) as the only child of a flex parent of the given
 * direction and width. selectTrigger.spec.ts measures its trigger: the same widget data must draw the same control in both directions.
 */
const selectTrigger = (dir: string, width: number) => (
  <div data-testid='parent' style={{ display: 'flex', flexDirection: dir === 'column' ? 'column' : 'row', width }}>
    <SelectWidget
      uid='trigger'
      widget={{} as never}
      widgetData={{
        allowedResources: [],
        mode: 'multiple',
        name: 'kind',
        options: [{ label: 'Agents', value: 'agent' }, { label: 'Tool servers', value: 'server' }],
        placeholder: 'All',
        prefix: 'Kind',
        queryParam: 'kind',
      } as never}
    />
  </div>
)

/** `?fixture=select-open` is the opened antd Select; with `dir=row|column&width=<n>` it is the multi-select trigger in a flex parent. */
export const selectOpen = (params: URLSearchParams) => (params.has('dir') ? selectTrigger(params.get('dir') ?? 'row', Number(params.get('width') ?? 600)) : open())
