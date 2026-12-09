import { describe, expect, it, vi } from 'vitest'

import { matchGatedAction, parseGatedActions, verbOfMethod, type WriteTarget } from './gatedActions'

const entry = (over: Record<string, unknown> = {}) => ({
  acr: 'gold',
  capability: 'access-request.decide',
  label: 'Approving an access request',
  match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] },
  ...over,
})

const target = (over: Partial<WriteTarget> = {}): WriteTarget => ({
  group: 'identity.example.com',
  namespace: 'team-a',
  resource: 'accessrequests',
  verb: 'patch',
  version: 'v1alpha1',
  ...over,
})

describe('verbOfMethod', () => {
  it.each([['POST', 'create'], ['PUT', 'update'], ['PATCH', 'patch'], ['DELETE', 'delete'], ['patch', 'patch']])('%s is %s', (method, verb) => {
    expect(verbOfMethod(method)).toBe(verb)
  })
  it('a read is no verb', () => { expect(verbOfMethod('GET')).toBeUndefined() })
})

describe('parseGatedActions', () => {
  it('reads the JSON text of actions.json', () => {
    const list = parseGatedActions(JSON.stringify([entry()]))
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ acr: 'gold', capability: 'access-request.decide', label: 'Approving an access request' })
    expect(list[0].match.apiVersions).toEqual(['*'])
    expect(list[0].match.namespaces).toBeUndefined()
  })

  it.each([['not json'], ['{"a":1}'], [''], [null], [undefined], [42]])('%j gates nothing', (raw) => {
    expect(parseGatedActions(raw)).toEqual([])
  })

  it('drops an invalid entry on its own and keeps the rest', () => {
    const drops: string[] = []
    const list = parseGatedActions([
      entry({ capability: 'a' }),
      entry({ capability: '' }),
      entry({ acr: 'has space' }),
      entry({ match: { group: 'x', resource: 'r' } }),
      entry({ match: { resource: 'r', verbs: ['patch'] } }),
      entry({ match: { group: 'x', resource: 'r', verbs: [] } }),
      entry({ match: { group: 'x', namespaces: [], resource: 'r', verbs: ['patch'] } }),
      entry({ match: { apiVersions: [''], group: 'x', resource: 'r', verbs: ['patch'] } }),
      'nope',
      entry({ capability: 'b' }),
    ], (reason) => { drops.push(reason) })
    expect(list.map((item) => item.capability)).toEqual(['a', 'b'])
    expect(drops).toHaveLength(8)
  })

  it('"" is a valid group (the core group)', () => {
    const [item] = parseGatedActions([entry({ match: { group: '', resource: 'secrets', verbs: ['delete'] } })])
    expect(item.match.group).toBe('')
  })
})

describe('matchGatedAction', () => {
  const list = parseGatedActions([entry()])

  it('matches the group, resource and verb', () => {
    expect(matchGatedAction(list, target())?.capability).toBe('access-request.decide')
  })

  it.each([
    ['another verb', { verb: 'delete' }],
    ['another resource', { resource: 'accessgrants' }],
    ['another group', { group: 'other.example.com' }],
    ['the core group', { group: '' }],
  ])('does not match %s', (_name, over) => {
    expect(matchGatedAction(list, target(over))).toBeUndefined()
  })

  it('verbs are case-insensitive', () => {
    expect(matchGatedAction(list, target({ verb: 'PATCH' }))).toBeDefined()
  })

  it('apiVersions default to every version, and restrict when given', () => {
    expect(matchGatedAction(list, target({ version: 'v9' }))).toBeDefined()
    const only = parseGatedActions([entry({ match: { apiVersions: ['v1alpha1'], group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] } })])
    expect(matchGatedAction(only, target({ version: 'v1alpha1' }))).toBeDefined()
    expect(matchGatedAction(only, target({ version: 'v1' }))).toBeUndefined()
  })

  it('namespaces: absent is all (cluster-scoped too); present restricts', () => {
    expect(matchGatedAction(list, target({ namespace: undefined }))).toBeDefined()
    const scoped = parseGatedActions([entry({ match: { group: 'identity.example.com', namespaces: ['team-a'], resource: 'accessrequests', verbs: ['patch'] } })])
    expect(matchGatedAction(scoped, target({ namespace: 'team-a' }))).toBeDefined()
    expect(matchGatedAction(scoped, target({ namespace: 'team-b' }))).toBeUndefined()
    expect(matchGatedAction(scoped, target({ namespace: undefined }))).toBeUndefined()
  })

  it('the core group "" matches a core resource', () => {
    const core = parseGatedActions([entry({ match: { group: '', resource: 'secrets', verbs: ['delete'] } })])
    expect(matchGatedAction(core, target({ group: '', resource: 'secrets', verb: 'delete', version: 'v1' }))).toBeDefined()
  })

  it('logs nothing and returns undefined on an empty list', () => {
    const spy = vi.spyOn(console, 'warn')
    expect(matchGatedAction([], target())).toBeUndefined()
    expect(spy).not.toHaveBeenCalled()
  })
})
