// @vitest-environment jsdom
/**
 * What the Review step shows, as data (mockup screen 08): the form's sections in the form's order, a
 * nested object as a sub-heading with rows under it, defaults marked, unset optional fields on one
 * line, the counts the action bar reads, and a title that says what happens to what.
 */
/* eslint-disable sort-keys/sort-keys-fix -- the values are written in the order of the form's fields */
import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { buildReview, reviewTitle, reviewVerbOf } from './reviewModel'

const SCHEMA: JSONSchema4 = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    namespace: { type: 'string', title: 'Namespace' },
    strategy: { type: 'string', title: 'Primary update strategy', default: 'unsupervised' },
    pdb: { type: 'boolean', title: 'Enable PDB', default: true },
    image: { type: 'string', title: 'Image name' },
    description: { type: 'string', title: 'Description' },
    storage: {
      type: 'object',
      title: 'Storage and resources',
      properties: {
        size: { type: 'string', title: 'Storage size' },
        resize: { type: 'boolean', title: 'Resize in use volumes' },
        resources: {
          type: 'object',
          title: 'Resources',
          properties: {
            requests: { type: 'object', title: 'requests', properties: { cpu: { type: 'string', title: 'CPU' }, memory: { type: 'string', title: 'Memory' } } },
            limits: { type: 'object', title: 'limits', properties: { cpu: { type: 'string', title: 'CPU', default: '500m' }, memory: { type: 'string', title: 'Memory', default: '512Mi' } } },
          },
        },
      },
    },
  },
}

const VALUES = {
  name: 'orders-db',
  namespace: 'team-payments',
  strategy: 'unsupervised',
  pdb: true,
  storage: { size: '20Gi', resize: false, resources: { requests: { cpu: '500m', memory: '1Gi' }, limits: { cpu: '500m', memory: '512Mi' } } },
}

const rowsOf = (model: ReturnType<typeof buildReview>, id: string) => model.groups.find((group) => group.id === id)?.rows ?? []

describe('grouping and order', () => {
  const model = buildReview({ schema: SCHEMA, values: VALUES })

  it('keeps the form sections, in the form order: name and location, general, then each object', () => {
    expect(model.groups.map((group) => group.id)).toEqual(['__location__', '__general__', 'storage'])
    expect(model.groups.map((group) => group.title)).toEqual(['Name and location', 'General', 'Storage and resources'])
  })

  it('keeps the schema order of the rows inside a section, not the order the values arrived in', () => {
    const shuffled = buildReview({ schema: SCHEMA, values: { pdb: true, namespace: 'n', name: 'a', strategy: 'unsupervised' } })
    expect(rowsOf(shuffled, '__location__').map((row) => (row.kind === 'row' ? row.label : '#'))).toEqual(['Name', 'Namespace'])
    expect(rowsOf(shuffled, '__general__').map((row) => (row.kind === 'row' ? row.label : '#'))).toEqual(['Primary update strategy', 'Enable PDB'])
  })

  it('leaves a section out when nothing in it was entered and nothing in it could be', () => {
    expect(buildReview({ schema: { properties: { a: { type: 'string' }, g: { properties: {}, type: 'object' } }, type: 'object' }, values: { a: 'x' } }).groups.map((group) => group.id)).toEqual(['__general__'])
  })

  it('a form without a schema is one group of its values, labelled by their keys said as words', () => {
    const plain = buildReview({ values: { b: 2, a: 'x' } })
    expect(plain.groups).toHaveLength(1)
    expect(rowsOf(plain, '__general__').map((row) => (row.kind === 'row' ? [row.label, row.value] : '#'))).toEqual([['B', '2'], ['A', 'x']])
  })
})

describe('nested values', () => {
  const rows = rowsOf(buildReview({ schema: SCHEMA, values: VALUES }), 'storage')

  it('shows a nested object as a sub-heading named by the titles down to it, with indented rows under it', () => {
    expect(rows.map((row) => (row.kind === 'heading' ? `# ${row.label}` : `${row.indent ? '  ' : ''}${row.label}=${row.value}`))).toEqual([
      'Storage size=20Gi',
      'Resize in use volumes=Off',
      '# Resources · requests',
      '  CPU=500m',
      '  Memory=1Gi',
      '# Resources · limits',
      '  CPU=500m',
      '  Memory=512Mi',
    ])
  })

  it('puts a group\u2019s own values first, then its nested groups, and writes no heading twice', () => {
    const group = (title: string, properties: Record<string, JSONSchema4>): JSONSchema4 => ({ properties, title, type: 'object' })
    const schema: JSONSchema4 = {
      properties: {
        storage: group('Storage', {
          resources: group('Resources', { requests: group('requests', { cpu: { title: 'CPU', type: 'string' } }), shared: { title: 'Shared', type: 'string' } }),
          size: { title: 'Size', type: 'string' },
        }),
      },
      type: 'object',
    }
    const values = { storage: { resources: { requests: { cpu: '1' }, shared: 'yes' }, size: '20Gi' } }
    expect(rowsOf(buildReview({ schema, values }), 'storage').map((row) => (row.kind === 'heading' ? `# ${row.label}` : `${row.indent ? '  ' : ''}${row.label}=${row.value}`))).toEqual([
      'Size=20Gi',
      '# Resources',
      '  Shared=yes',
      '# Resources \u00b7 requests',
      '  CPU=1',
    ])
  })

  it('never produces a YAML block', () => {
    expect(JSON.stringify(rows)).not.toMatch(/:\s*\n|- /)
  })

  it('shows a list of objects as one sub-heading per item, and a list of scalars on one row', () => {
    const model = buildReview({ values: { hosts: [{ host: 'a.io', port: 80 }, { host: 'b.io' }], tags: ['x', 'y'] } })
    expect(rowsOf(model, '__general__').map((row) => (row.kind === 'heading' ? `# ${row.label}` : `${row.label}=${row.value}`))).toEqual(['Tags=x, y', '# Hosts · 1', 'Host=a.io', 'Port=80', '# Hosts · 2', 'Host=b.io'])
  })

  it('leaves out an object nothing was entered in, at every depth', () => {
    const model = buildReview({ values: { ingress: { hosts: [{ host: 'b.io', paths: [] }] }, name: 'demo', service: {}, serviceAccount: { create: undefined, name: '' }, tags: [] } })
    const text = JSON.stringify(model.groups)
    expect(text).toContain('b.io')
    for (const absent of ['service', 'tags', 'serviceAccount', 'paths']) { expect(text).not.toContain(absent) }
  })
})

describe('defaults', () => {
  it('marks a value equal to the schema default, and only that', () => {
    const marked = rowsOf(buildReview({ schema: SCHEMA, values: VALUES }), 'storage').flatMap((row) => (row.kind === 'row' && row.isDefault ? [`${row.label}=${row.value}`] : []))
    expect(marked).toEqual(['CPU=500m', 'Memory=512Mi'])
    const general = rowsOf(buildReview({ schema: SCHEMA, values: VALUES }), '__general__').flatMap((row) => (row.kind === 'row' && row.isDefault ? [row.label] : []))
    expect(general).toEqual(['Primary update strategy', 'Enable PDB'])
  })

  it('does not mark a value that differs from the default', () => {
    const changed = rowsOf(buildReview({ schema: SCHEMA, values: { ...VALUES, strategy: 'supervised' } }), '__general__')
    expect(changed.find((row) => row.kind === 'row' && row.label === 'Primary update strategy')).toMatchObject({ isDefault: false })
  })

  it('counts the values you set and the defaults, as the action bar reads them', () => {
    const model = buildReview({ schema: SCHEMA, values: VALUES })
    expect(model.defaults).toBe(4)
    expect(model.set).toBe(6)
  })
})

describe('Name and location', () => {
  it('holds the name and namespace, a form with only those has no other group, and one without them has no such group', () => {
    const only = buildReview({ schema: { properties: { name: { type: 'string' }, namespace: { type: 'string' } }, type: 'object' }, values: { name: 'a', namespace: 'b' } })
    expect(only.groups.map((group) => [group.id, group.title])).toEqual([['__location__', 'Values']])
    const without = buildReview({ schema: { properties: { a: { type: 'string' }, g: { properties: { x: { type: 'string' } }, type: 'object' } }, type: 'object' }, values: { a: '1', g: { x: '2' } } })
    expect(without.groups.map((group) => group.id)).toEqual(['__general__', 'g'])
  })

  it('holds the portal composition form\'s name and namespace, which a blueprint\'s own namespace does not displace', () => {
    const model = buildReview({
      schema: { properties: { __composition_name__: { title: 'Name', type: 'string' }, __composition_namespace__: { title: 'Composition namespace', type: 'string' }, replicas: { type: 'number' } }, type: 'object' },
      values: { __composition_name__: 'a', __composition_namespace__: 'b', replicas: 2 },
    })
    expect(model.groups.map((group) => group.id)).toEqual(['__location__', '__general__'])
    expect(rowsOf(model, '__location__').map((row) => (row.kind === 'row' ? row.label : '#'))).toEqual(['Name', 'Composition namespace'])
  })

  it('says a field without a title as words: the form\'s own label, while an unknown value is its key said as words', () => {
    const model = buildReview({ schema: { properties: { enablePDB: { type: 'boolean' } }, type: 'object' }, values: { enablePDB: true, stray_key: 1 } })
    expect(rowsOf(model, '__general__').map((row) => (row.kind === 'row' ? row.label : '#'))).toEqual(['Enable PDB', 'Stray key'])
  })
})

describe('Not set', () => {
  it('collapses the optional fields nothing was entered in into one entry per group', () => {
    const model = buildReview({ schema: SCHEMA, values: VALUES })
    expect(model.groups[0].unset).toEqual([])
    expect(model.groups[1].unset).toEqual(['Image name', 'Description'])
    expect(model.groups[2].unset).toEqual([])
  })

  it('names a nested field that was left empty, and never a hidden one', () => {
    const model = buildReview({ hide: ['description'], schema: SCHEMA, values: { ...VALUES, storage: { size: '1Gi' } } })
    expect(model.groups[1].unset).toEqual(['Image name'])
    expect(model.groups[2].unset).toEqual(['Resize in use volumes', 'CPU', 'Memory', 'CPU', 'Memory'])
  })
})

describe('secrets and option labels', () => {
  it('shows a secret as the mask, never its value', () => {
    const model = buildReview({ schema: { properties: { password: { format: 'password', title: 'Password', type: 'string' } }, type: 'object' }, values: { password: 'hunter2' } })
    expect(JSON.stringify(model)).not.toContain('hunter2')
    expect(JSON.stringify(model)).toContain('••••••')
  })

  it('shows a labelled option by its title and its value', () => {
    const schema: JSONSchema4 = { properties: { country: { oneOf: [{ const: 'IT', title: 'Italy' }], title: 'Country', type: 'string' } }, type: 'object' }
    expect(rowsOf(buildReview({ schema, values: { country: 'IT' } }), '__general__')[0]).toMatchObject({ value: 'Italy (IT)' })
  })

  it('counts the top-level fields Agentiko drafted', () => {
    const model = buildReview({ agentKeys: ['name', 'ghost'], schema: SCHEMA, values: VALUES })
    expect(model.authored).toBe(1)
    expect(rowsOf(model, '__location__')[0]).toMatchObject({ agent: true })
  })
})

describe('the title says what will happen to what', () => {
  it('names the verb of the write', () => {
    expect(reviewVerbOf('POST')).toBe('create')
    expect(reviewVerbOf('PUT')).toBe('update')
    expect(reviewVerbOf('PATCH')).toBe('update')
    expect(reviewVerbOf('DELETE')).toBeUndefined()
    expect(reviewVerbOf(undefined)).toBeUndefined()
  })

  it('creating: "Create <name> in <namespace>"', () => {
    expect(reviewTitle('create', { name: 'orders-db', namespace: 'team-payments' })).toBe('Create orders-db in team-payments')
  })

  it('updating: "Update <name> in <namespace>"', () => {
    expect(reviewTitle('update', { name: 'orders-db', namespace: 'team-payments' })).toBe('Update orders-db in team-payments')
  })

  it('reads the name and namespace of metadata, when that is where the form has them', () => {
    expect(reviewTitle('create', { metadata: { name: 'a', namespace: 'b' } })).toBe('Create a in b')
  })

  it('reads the portal composition form\'s own name and namespace fields', () => {
    expect(reviewTitle('create', { __composition_name__: 'orders-db', __composition_namespace__: 'team-payments', namespace: 'payments' })).toBe('Create orders-db in team-payments')
  })

  it('falls back to what is true: no namespace, then no name, then no verb', () => {
    expect(reviewTitle('create', { name: 'orders-db' })).toBe('Create orders-db')
    expect(reviewTitle('update', {})).toBe('Review before saving')
    expect(reviewTitle('create', { namespace: 'only-ns' })).toBe('Review before creating')
    expect(reviewTitle(undefined, { name: 'orders-db', namespace: 'x' })).toBe('Review what will be sent')
  })

  it('takes the name as text: markup in it is not interpreted', () => {
    expect(reviewTitle('create', { name: '<b>x</b>', namespace: 'n' })).toBe('Create <b>x</b> in n')
  })
})

describe('what a section holds, and the key of every row', () => {
  const model = buildReview({ schema: SCHEMA, values: VALUES })

  it('names each section by what it holds: your values, only defaults, or nothing', () => {
    const states = buildReview({
      schema: { properties: { a: { default: 'x', type: 'string' }, g: { properties: { p: { type: 'string' } }, type: 'object' }, h: { properties: { q: { default: 1, type: 'integer' } }, type: 'object' } }, type: 'object' },
      values: { a: 'x', h: { q: 1 } },
    })
    expect(states.groups.map((each) => [each.id, each.state])).toEqual([['__general__', 'defaults'], ['g', 'none'], ['h', 'defaults']])
    expect(model.groups.map((each) => each.state)).toEqual(['set', 'defaults', 'set'])
  })

  it('gives each section its own counts, which add up to the model\'s (the action bar reads the model\'s)', () => {
    expect(model.groups.reduce((total, each) => total + each.set, 0)).toBe(model.set)
    expect(model.groups.reduce((total, each) => total + each.defaults, 0)).toBe(model.defaults)
  })

  it('gives every row the path of its field in the payload, nested objects and list items included', () => {
    const paths = model.groups.flatMap((each) => each.rows).flatMap((row) => (row.kind === 'row' ? [row.path] : []))
    expect(paths).toContain('name')
    expect(paths).toContain('storage.resources.requests.cpu')
    const list = buildReview({ schema: { properties: { hosts: { items: { properties: { host: { type: 'string' } }, type: 'object' }, type: 'array' } }, type: 'object' }, values: { hosts: [{ host: 'a' }, { host: 'b' }] } })
    expect(list.groups[0].rows.flatMap((row) => (row.kind === 'row' ? [row.path] : []))).toEqual(['hosts.0.host', 'hosts.1.host'])
  })
})

describe('the fields left unset', () => {
  const schema: JSONSchema4 = {
    properties: {
      childKrateo: {
        properties: {
          authn: { properties: { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' } }, title: 'Authn', type: 'object' },
          snowplow: { properties: { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' } }, title: 'Snowplow', type: 'object' },
          watchNamespaces: { title: 'Watch namespaces', type: 'string' },
        },
        title: 'Child krateo',
        type: 'object',
      },
      name: { title: 'Name', type: 'string' },
    },
    type: 'object',
  }

  it('says whose each one is: the objects it sits in and its path, so two Names are two fields', () => {
    const unset = buildReview({ schema, values: { name: 'a' } })
    const child = unset.groups.find((each) => each.id === 'childKrateo')
    expect(child?.state).toBe('none')
    expect(child?.unsetFields).toEqual([
      { label: 'Name', parents: ['Authn'], path: 'childKrateo.authn.name' },
      { label: 'Repo', parents: ['Authn'], path: 'childKrateo.authn.repo' },
      { label: 'Name', parents: ['Snowplow'], path: 'childKrateo.snowplow.name' },
      { label: 'Repo', parents: ['Snowplow'], path: 'childKrateo.snowplow.repo' },
      { label: 'Watch namespaces', parents: [], path: 'childKrateo.watchNamespaces' },
    ])
  })

  it('counts them over every section, the number the summary header shows', () => {
    expect(buildReview({ schema, values: { name: 'a' } }).unset).toBe(5)
    expect(buildReview({ schema, values: { childKrateo: { watchNamespaces: 'x' }, name: 'a' } }).unset).toBe(4)
  })

  it('counts none for a hidden field', () => {
    expect(buildReview({ hide: ['childKrateo'], schema, values: { name: 'a' } }).unset).toBe(0)
  })
})

describe('defaults inside a list of objects', () => {
  // The shape of a real order: three values set by the person, and a list whose default holds three entries of two values each.
  const entries = [{ builders: 1, name: 'alpha' }, { builders: 2, name: 'beta' }, { builders: 3, name: 'gamma' }]
  const listSchema = {
    properties: {
      cluster: { default: 'prod', type: 'string' },
      pools: { default: entries, items: { properties: { builders: { type: 'integer' }, name: { type: 'string' } }, type: 'object' }, type: 'array' },
      region: { type: 'string' },
      size: { type: 'integer' },
    },
    type: 'object',
  } as const
  const base = { cluster: 'staging', region: 'eu', size: 3 }
  const counts = (pools: unknown) => {
    const model = buildReview({ schema: listSchema, values: { ...base, pools } })
    return { defaults: model.defaults, set: model.set }
  }

  it('counts the entries of an untouched list as defaults, not as values the person set', () => {
    expect(counts(entries)).toEqual({ defaults: 6, set: 3 })
  })

  it('marks the rows of an untouched entry as defaults', () => {
    const model = buildReview({ schema: listSchema, values: { ...base, pools: entries } })
    const rows = model.groups.flatMap((group) => group.rows).filter((row) => row.kind === 'row' && row.path.startsWith('pools.'))
    expect(rows).toHaveLength(6)
    expect(rows.every((row) => row.kind === 'row' && row.isDefault)).toBe(true)
  })

  it('counts a changed entry as the person\u2019s, and the others stay defaults', () => {
    expect(counts([entries[0], { builders: 5, name: 'beta' }, entries[2]])).toEqual({ defaults: 4, set: 5 })
  })

  it('counts an added entry as the person\u2019s', () => {
    expect(counts([...entries, { builders: 4, name: 'delta' }])).toEqual({ defaults: 6, set: 5 })
  })

  it('counts a list with an entry removed as the person\u2019s only for what is still shown', () => {
    expect(counts([entries[0], entries[1]])).toEqual({ defaults: 4, set: 3 })
  })
})
