import { useLocation } from 'react-router'

import RangePicker from '../src/widgets/RangePicker/RangePicker'

import type { Fixtures } from './harness'

/**
 * `?fixture=range-picker-query&named=<0|1>`: a RangePicker, and under it the page's query as the widgets on the page read it.
 * `named=1` binds it to `costFrom` / `costTo` (RFC 3339); `named=0` is the picker as it was (`from` / `to` in epoch seconds and
 * `range=custom`). rangePickerQuery.spec.ts picks two days and reads the query.
 */
const HOST = new Set(['fixture', 'mode', 'named'])

/** The page's query, one `name=value` per line, as a widget reads it (decoded). */
const Query = () => {
  const lines = [...new URLSearchParams(useLocation().search)].filter(([name]) => !HOST.has(name)).map(([name, value]) => `${name}=${value}`)
  return <output data-testid='query' style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 8, whiteSpace: 'pre-line' }}>{lines.join('\n') || '(no query)'}</output>
}

export const rangePickerQuery = (named: boolean) => (
  <div data-testid='picker' style={{ width: 420 }}>
    <RangePicker
      resourcesRefs={{ items: [] }}
      uid='range'
      widget={{} as never}
      widgetData={{ allowClear: true, format: 'DD MMM YYYY', ...(named ? { queryParamFrom: 'costFrom', queryParamTo: 'costTo' } : {}) }}
    />
    <Query />
  </div>
)

export const fixtures: Fixtures = { 'range-picker-query': (params) => rangePickerQuery(params.get('named') === '1') }
