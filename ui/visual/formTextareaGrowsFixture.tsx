import FormWidget from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-textarea-grows&width=<n>`: a support request that was filled in before the form opened (a long text with many lines
 * and a few long lines), beside a box with `maxRows`, an empty box and a box with `fill`. formTextareaGrows.spec.ts measures each box
 * against its own text: the filled one shows all of it, the one with `maxRows` stops there and scrolls, the empty one has its `rows`.
 */
const lines = Array.from({ length: 14 }, (_, index) => `Line ${index + 1}: the pump in rack ${index + 1} stopped answering after the update and it needs a look today.`)
const schema = {
  properties: {
    capped: { title: 'Capped', type: 'string' },
    empty: { title: 'Empty', type: 'string' },
    request: { title: 'Request', type: 'string' },
  },
  type: 'object',
}
const initialValues = { capped: lines.join('\n'), request: lines.join('\n') }

export const fixtures: Fixtures = {
  'form-textarea-grows': (params) => (
    <div style={{ width: Number(params.get('width') ?? 800) }}>
      <FormWidget
        resourcesRefs={{ items: [{ allowed: true, id: 'ref', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', payload: {}, verb: 'PUT' }] }}
        uid='textarea-grows'
        widget={{} as never}
        widgetData={{
          actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
          buttonConfig: { primary: { label: 'Send' } },
          initialValues,
          schema,
          submitActionId: 'submit',
          textareas: [{ name: 'request', rows: 3 }, { maxRows: 5, name: 'capped', rows: 3 }, { name: 'empty', rows: 4 }],
        } as never}
      />
    </div>
  ),
  // A request form of the kind a public page offers: a few short fields, a message of 3 rows, and the button under it.
  'form-textarea-request': (params) => (
    <div style={{ width: Number(params.get('width') ?? 800) }}>
      <FormWidget
        resourcesRefs={{ items: [{ allowed: true, id: 'ref', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', payload: {}, verb: 'POST' }] }}
        uid='textarea-request'
        widget={{} as never}
        widgetData={{
          actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
          buttonConfig: { primary: { label: 'Send request' } },
          schema: { properties: { email: { title: 'Email', type: 'string' }, message: { title: 'Why do you need an account', type: 'string' }, name: { title: 'Name', type: 'string' } }, type: 'object' },
          submitActionId: 'submit',
          textareas: [{ name: 'message', rows: 3 }],
        } as never}
      />
    </div>
  ),
}
