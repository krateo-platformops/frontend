import Input from '../src/widgets/Input/Input'
import RangePicker from '../src/widgets/RangePicker/RangePicker'

import type { Fixtures } from './harness'

/** `?fixture=filter-fields`: the fields of a list's filter bar that no widget example shows: a search box with its button, and a range of dates. */
const bound = { resourcesRefs: { items: [] }, widget: {} as never }

export const fixtures: Fixtures = {
  'filter-fields': () => (
    <div style={{ display: 'grid', gap: 16, width: 420 }}>
      <div data-testid='search'><Input {...bound} uid='search' widgetData={{ name: 'q', placeholder: 'Search by name', queryParam: 'q' }} /></div>
      <div data-testid='range'><RangePicker {...bound} uid='range' widgetData={{ queryParamFrom: 'from', queryParamTo: 'to' }} /></div>
    </div>
  ),
}
