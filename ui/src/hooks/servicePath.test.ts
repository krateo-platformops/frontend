/* eslint-disable no-template-curly-in-string -- `${name}` is the placeholder syntax under test */
import { describe, expect, it } from 'vitest'

import { causeLabel, causeLinkPath, causesOfRefusal, fillPath, fillQuery, placeholderSource } from './servicePath'

describe('the path of a service action', () => {
  it('fills each placeholder as ONE segment, whatever the value holds', () => {
    expect(fillPath('/groups/${id}/members', { id: 'a/b?c#d' })).toBe('/groups/a%2Fb%3Fc%23d/members')
    expect(fillPath('/x-${id}', { id: '%2e%2e' })).toBe('/x-%252e%252e')
  })

  it('refuses a value that would be a dot segment', () => {
    expect(fillPath('/groups/${id}', { id: '..' })).toBeNull()
    expect(fillPath('/groups/${id}', { id: '.' })).toBeNull()
  })

  it.each([['missing', {}], ['empty', { id: '' }], ['blank', { id: '  ' }], ['a list', { id: ['a'] }], ['an object', { id: { a: 1 } }]])(
    'a placeholder that is %s makes the address unbuildable',
    (_name, source) => { expect(fillPath('/groups/${id}', source)).toBeNull() },
  )

  it('reads nested values of the row, as the other row actions do', () => {
    expect(fillPath('/groups/${metadata.name}', { metadata: { name: 'ops' } })).toBe('/groups/ops')
  })

  it('a row’s value wins over the page’s, and the page fills what the row lacks', () => {
    const source = placeholderSource({ id: 'page', org: 'acme' }, { id: 'row' })
    expect(fillPath('/o/${org}/g/${id}', source)).toBe('/o/acme/g/row')
  })

  it('keeps the literals next to placeholders, as the generic resource path needs', () => {
    expect(fillPath('/resources/${namespace}/rbac.authorization.k8s.io/v1/rolebindings/${name}', { name: 'orders-readers', namespace: 'orders' }))
      .toBe('/resources/orders/rbac.authorization.k8s.io/v1/rolebindings/orders-readers')
  })

  it('a path with no placeholder is as written', () => {
    expect(fillPath('/groups', {})).toBe('/groups')
  })
})

describe('the query of a service action', () => {
  it('fills each value, leaving it for the call to encode as one value', () => {
    expect(fillQuery({ people: '${people}', q: 'x' }, { people: 5 })).toEqual({ people: '5', q: 'x' })
  })

  it('is undefined when there is none, and null when a value cannot be filled', () => {
    expect(fillQuery(undefined, {})).toBeUndefined()
    expect(fillQuery({ people: '${people}' }, {})).toBeNull()
  })
})

describe('the causes of a refusal and where they link', () => {
  const body = { details: { causes: [
    { field: 'orders/orders-readers', message: 'names this group', reason: 'RoleBinding' },
    { field: 'orders-readers', message: 'names it', reason: 'ClusterRoleBinding' },
    { field: '/org/team', message: 'member of', reason: 'Group' },
    { field: 'x', message: 'no reason' },
    'text',
    null,
  ] } }
  const links = [
    { parts: ['namespace', 'name'], path: '/rolebindings/${namespace}/${name}', reason: 'RoleBinding', split: '/' },
    { path: '/clusterrolebindings/${field}', reason: 'ClusterRoleBinding' },
    { path: '/groups/${field}', reason: 'Group' },
  ]

  it('reads only well-formed causes', () => {
    expect(causesOfRefusal(body).map((cause) => cause.reason)).toEqual(['RoleBinding', 'ClusterRoleBinding', 'Group'])
    expect(causesOfRefusal({})).toEqual([])
    expect(causesOfRefusal(null)).toEqual([])
  })

  it('splits where the author said, and takes a whole field as one segment otherwise', () => {
    const [role, cluster, group] = causesOfRefusal(body)
    expect(causeLinkPath(role, links)).toBe('/rolebindings/orders/orders-readers')
    expect(causeLinkPath(cluster, links)).toBe('/clusterrolebindings/orders-readers')
    expect(causeLinkPath(group, links)).toBe('/groups/%2Forg%2Fteam')
  })

  it('a cause with no entry, or one that does not fit its entry, is text', () => {
    const [role] = causesOfRefusal(body)
    expect(causeLinkPath(role, [])).toBeNull()
    expect(causeLinkPath(role, undefined)).toBeNull()
    expect(causeLinkPath({ ...role, field: 'only-one' }, links)).toBeNull()
    expect(causeLinkPath({ ...role, field: 'a/b/c' }, links)).toBeNull()
    expect(causeLinkPath({ ...role, field: '/name' }, links)).toBeNull()
    expect(causeLinkPath({ ...role, field: '../x' }, links)).toBeNull()
  })

  it('a link that is not a path of this portal is refused', () => {
    const cause = { field: 'x', message: '', reason: 'R' }
    expect(causeLinkPath(cause, [{ path: '//evil.example/${field}', reason: 'R' }])).toBeNull()
    expect(causeLinkPath(cause, [{ path: 'https://evil.example/${field}', reason: 'R' }])).toBeNull()
    expect(causeLinkPath(cause, [{ path: '/a\\${field}', reason: 'R' }])).toBeNull()
  })

  describe('the sentence of its own an entry gives a cause', () => {
    const declared = { label: 'Declared by ${name} in ${namespace}', parts: ['namespace', 'name'], path: '/objects/${namespace}/${name}', reason: 'GroupMembership', split: '/' }
    const cause = { field: 'orders/orders-readers', message: 'The service says this in English', reason: 'GroupMembership' }

    it('fills the pieces of the field and the reason', () => {
      expect(causeLabel(cause, [declared])).toBe('Declared by orders-readers in orders')
      expect(causeLabel(cause, [{ ...declared, label: '${reason}: ${name}' }])).toBe('GroupMembership: orders-readers')
      expect(causeLabel({ ...cause, field: '/org/team' }, [{ label: 'Group ${field}', path: '/g/${field}', reason: 'GroupMembership' }])).toBe('Group /org/team')
    })

    it('has none without an entry, without a label, or with a label of spaces', () => {
      expect(causeLabel(cause, undefined)).toBeNull()
      expect(causeLabel(cause, [])).toBeNull()
      expect(causeLabel(cause, [{ ...declared, reason: 'Other' }])).toBeNull()
      const { label: _label, ...bare } = declared
      expect(causeLabel(cause, [bare])).toBeNull()
      expect(causeLabel(cause, [{ ...declared, label: '  ' }])).toBeNull()
    })

    it('never gives a sentence with a gap: a field that does not cut, an empty piece, a placeholder nobody fills', () => {
      expect(causeLabel({ ...cause, field: 'only-one' }, [declared])).toBeNull()
      expect(causeLabel({ ...cause, field: 'a/b/c' }, [declared])).toBeNull()
      expect(causeLabel({ ...cause, field: 'orders/' }, [declared])).toBeNull()
      expect(causeLabel(cause, [{ ...declared, label: 'Declared by ${owner}' }])).toBeNull()
      expect(causeLabel(cause, [{ ...declared, label: 'Declared by ${constructor}' }])).toBeNull()
    })

    it('draws a value as text: markup stays markup characters, and a placeholder inside a value is not read again', () => {
      expect(causeLabel({ ...cause, field: '<b>x/${name}' }, [declared])).toBe('Declared by ${name} in <b>x')
      expect(causeLabel({ ...cause, field: 'orders/<img src=x onerror=1>' }, [declared])).toBe('Declared by <img src=x onerror=1> in orders')
    })

    it('leaves the link to causeLinkPath alone', () => {
      expect(causeLinkPath(cause, [declared])).toBe('/objects/orders/orders-readers')
    })
  })
})
