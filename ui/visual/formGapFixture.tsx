import FormWidget from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

const fields = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`field${index}`, { title: `Field ${index + 1}`, type: 'string' }]))

/** `?fixture=form-gap&fields=3[&width=560]`: a plain form (no sections) of that many fields, for formGap.spec.ts to measure the space above its buttons. */
export const formGap = (fieldCount: number, width: number) => (
  <div style={{ width }}>
    <FormWidget
      resourcesRefs={{ items: [{ allowed: true, apiVersion: 'v1', id: 'ref', name: 'x', namespace: 'demo', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', resource: 'configmaps', verb: 'POST' }] } as never}
      uid='gap'
      widget={{} as never}
      widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, buttonConfig: { primary: { label: 'Save' } }, schema: { properties: fields(fieldCount), type: 'object' }, submitActionId: 'submit', title: 'Settings' }}
    />
  </div>
)

export const fixtures: Fixtures = {
  'form-gap': (params) => formGap(Number(params.get('fields') ?? 3), Number(params.get('width') ?? 560)),
}
