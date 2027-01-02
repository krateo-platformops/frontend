// eslint-disable-next-line no-restricted-imports -- a DrawerHeader + drawerCloseProps + LAYER drawer, as #86 §0.10 asks
import { Drawer, Flex, Form, Input } from 'antd'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router'

import { DrawerHeader, drawerCloseProps } from '../src/components/DrawerHeader/DrawerHeader'
import { LAYER } from '../src/theme/layers'
import DatePicker from '../src/widgets/DatePicker/DatePicker'
import RangePicker from '../src/widgets/RangePicker/RangePicker'

import type { Fixtures } from './harness'

/**
 * `?fixture=picker-phone&kind=range|date|week|month|quarter|year`: one picker across the window, for pickerPhone.spec.ts.
 * `&at=middle|bottom` puts the range picker lower on the page, `&at=drawer` in a drawer, `&at=row` in a row of filters.
 * The range picker writes the page's query, shown under it; the others are the form control, in a Form.
 */
const Query = () => {
  const search = new URLSearchParams(useLocation().search)
  return <output data-testid='query'>{[search.get('from'), search.get('to')].join(' ')}</output>
}

const TOP: Record<string, string> = { bottom: '88vh', middle: '45vh' }

const placed = (at: string, picker: ReactNode) => {
  if (at === 'drawer') {
    return (
      <Drawer {...drawerCloseProps} open size='100%' title={<DrawerHeader title='Filtri' />} zIndex={LAYER.DRAWER}>
        {picker}
      </Drawer>
    )
  }
  if (at === 'row') {
    return (
      <Flex gap='small' wrap>
        <Input placeholder='Nome' style={{ width: 160 }} />
        <Input placeholder='Namespace' style={{ width: 160 }} />
        {picker}
      </Flex>
    )
  }
  return <div style={{ paddingTop: TOP[at] }}>{picker}</div>
}

const draw = (kind: string, at: string) => {
  const props = { resourcesRefs: { items: [] }, uid: 'picker', widget: {} as never }
  if (kind === 'range') {
    return placed(at, (
      <div>
        <RangePicker {...props} widgetData={{ allowClear: true }} />
        <div><Query /></div>
      </div>
    ))
  }
  return (
    <Form>
      <DatePicker {...props} widgetData={{ name: 'day', picker: kind as 'date' }} />
    </Form>
  )
}

export const fixtures: Fixtures = { 'picker-phone': (params) => draw(params.get('kind') ?? 'range', params.get('at') ?? 'top') }
export const followsLang = ['picker-phone']
