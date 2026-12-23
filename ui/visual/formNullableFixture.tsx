import FormWidget from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-nullable&width=<n>`: the edit form of an object whose schema writes "this or null" as a type list, holding a stored object for
 * each (and one stored null). formNullable.spec.ts reads it: every stored object is fields, none is "[object Object]".
 */
const schema = {
  properties: {
    enabled: { title: 'Enabled', type: ['boolean', 'null'] },
    name: { title: 'Name', type: 'string' },
    network: { properties: { host: { title: 'Host', type: 'string' }, ports: { items: { type: 'integer' }, title: 'Ports', type: ['array', 'null'] } }, title: 'Network', type: ['object', 'null'] },
    replicas: { title: 'Replicas', type: ['integer', 'null'] },
    schedule: { properties: { every: { title: 'Every', type: 'string' } }, title: 'Schedule', type: ['object', 'null'] },
    settings: { properties: { limits: { properties: { cpu: { title: 'CPU', type: 'integer' } }, title: 'Limits', type: ['object', 'null'] }, mode: { title: 'Mode', type: 'string' } }, title: 'Settings', type: ['object', 'null'] },
  },
  required: ['name'],
  type: 'object',
}
const initialValues = { enabled: null, name: 'demo', network: { host: 'h', ports: [80, 443] }, replicas: 3, schedule: null, settings: { limits: { cpu: 2 }, mode: 'fast' } }

export const fixtures: Fixtures = {
  'form-nullable': (params) => (
    <div style={{ width: Number(params.get('width') ?? 800) }}>
      <FormWidget
        resourcesRefs={{ items: [{ allowed: true, apiVersion: 'v1', id: 'ref', name: 'x', namespace: 'demo', path: '/call?resource=configmaps&apiVersion=v1&name=x&namespace=demo', resource: 'configmaps', verb: 'PUT' }] }}
        uid='nullable'
        widget={{} as never}
        widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, buttonConfig: { primary: { label: 'Save' } }, initialValues, schema, submitActionId: 'submit' } as never}
      />
    </div>
  ),
}
