import FormWidget from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

const fields = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`field${index}`, { title: `Field ${index + 1}`, type: 'string' }]))

/**
 * `?fixture=form-bar&fields=3|30[&height=420][&width=560]`: a Form with that many fields in a box of fixed height that scrolls. With a few
 * fields nothing scrolls and the action bar is just its buttons; with many, the bar floats over the fields and draws its frame.
 * formBar.spec.ts reads the bar's `extraSticks` class before and after scrolling.
 */
export const formBar = (fieldCount: number, height: number, width: number) => (
  <div data-testid='scroller' style={{ height, overflow: 'auto', width }}>
    <FormWidget
      resourcesRefs={{ items: [{ allowed: true, apiVersion: 'v1', id: 'ref', name: 'x', namespace: 'demo', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', resource: 'configmaps', verb: 'POST' }] } as never}
      uid='bar'
      widget={{} as never}
      widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, buttonConfig: { primary: { label: 'Save' } }, schema: { properties: fields(fieldCount), type: 'object' }, submitActionId: 'submit', title: 'Settings' }}
    />
  </div>
)

export const fixtures: Fixtures = {
  'form-bar': (params) => formBar(Number(params.get('fields') ?? 3), Number(params.get('height') ?? 420), Number(params.get('width') ?? 560)),
}
