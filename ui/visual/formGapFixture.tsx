import FormWidget from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

const fields = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`field${index}`, { title: `Field ${index + 1}`, type: 'string' }]))

/** `?fixture=form-gap&fields=3[&width=560][&height=420]`: a plain form (no sections) of that many fields, in a box that scrolls when a height is given, for formGap.spec.ts to measure the space above its buttons and where they stand while the bar sticks. */
export const formGap = (fieldCount: number, width: number, height?: number) => (
  <div data-testid='scroller' style={{ height, overflow: height ? 'auto' : undefined, width }}>
    <FormWidget
      resourcesRefs={{ items: [{ allowed: true, apiVersion: 'v1', id: 'ref', name: 'x', namespace: 'demo', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', resource: 'configmaps', verb: 'POST' }] } as never}
      uid='gap'
      widget={{} as never}
      widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, buttonConfig: { primary: { label: 'Save' } }, schema: { properties: fields(fieldCount), type: 'object' }, submitActionId: 'submit', title: 'Settings' }}
    />
  </div>
)

export const fixtures: Fixtures = {
  'form-gap': (params) => formGap(Number(params.get('fields') ?? 3), Number(params.get('width') ?? 560), params.has('height') ? Number(params.get('height')) : undefined),
}
