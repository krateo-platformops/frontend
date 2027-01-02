import TabBar from '../src/components/TabBar'

import type { Fixtures } from './harness'

/** `?fixture=tab-bar-overflow`: seven tabs between two buttons, more than a phone's width holds. tabBarOverflow.spec.ts walks them with the keyboard. */
const TAB_NAMES = ['Overview', 'Policies', 'Sessions', 'Permissions', 'Telemetry', 'Cost and usage', 'Settings']

export const fixtures: Fixtures = {
  'tab-bar-overflow': () => (
    <>
      <button type='button'>Before</button>
      <TabBar items={TAB_NAMES.map((name) => ({ children: <p>{`Content of ${name}`}</p>, key: name, label: name }))} />
      <button type='button'>After</button>
    </>
  ),
}
