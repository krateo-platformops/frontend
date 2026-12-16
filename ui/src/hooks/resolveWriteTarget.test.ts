/**
 * The target of a write follows the body it sends: the namespace (and, for PUT/PATCH/DELETE, the name) the
 * built payload carries; the ref's own are only the default for a body that carries none.
 */
import { describe, expect, it } from 'vitest'

import { resolveWriteTarget } from './actionUrls'
import { buildPayload } from './buildPayload'

const REF = '/call?apiVersion=v1&resource=events&name=ref-name&namespace=krateo-system'
const query = (path: string) => new URLSearchParams(path.split('?')[1])
const body = (metadata: Record<string, string>) => ({ metadata })

describe('resolveWriteTarget: a templated action (no form)', () => {
  for (const verb of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    it(`${verb}: the payload's namespace is the target`, () => {
      const url = query(resolveWriteTarget(REF, verb, body({ name: 'e1', namespace: 'zz-s3-ns' }), false))
      expect(url.get('namespace')).toBe('zz-s3-ns')
      expect(url.get('name')).toBe('e1')
      expect(url.get('resource')).toBe('events')
    })

    it(`${verb}: a payload with no namespace leaves the ref's as the default`, () => {
      const url = query(resolveWriteTarget(REF, verb, body({ name: 'e1' }), false))
      expect(url.get('namespace')).toBe('krateo-system')
      expect(url.get('name')).toBe('e1')
    })

    it(`${verb}: a payload with neither leaves the ref's path exactly as it is`, () => {
      expect(resolveWriteTarget(REF, verb, {}, false)).toBe(REF)
      expect(resolveWriteTarget(REF, verb, undefined, false)).toBe(REF)
    })
  }

  it('a namespace alone moves the namespace and keeps the ref\'s name', () => {
    const url = query(resolveWriteTarget(REF, 'DELETE', body({ namespace: 'zz-s3-ns' }), false))
    expect(url.get('namespace')).toBe('zz-s3-ns')
    expect(url.get('name')).toBe('ref-name')
  })

  it('a POST to the collection placeholder keeps it when the body names no object', () => {
    const collection = '/call?apiVersion=v1&resource=events&name=-&namespace=krateo-system'
    const url = query(resolveWriteTarget(collection, 'POST', body({ namespace: 'zz-s3-ns' }), false))
    expect(url.get('name')).toBe('-')
    expect(url.get('namespace')).toBe('zz-s3-ns')
  })
})

describe('resolveWriteTarget: a Form submit keeps its rule (the body alone)', () => {
  it('POST: the body\'s namespace, and the collection placeholder with no name', () => {
    const url = query(resolveWriteTarget(REF, 'POST', body({ namespace: 'zz-s3-ns' }), true))
    expect(url.get('namespace')).toBe('zz-s3-ns')
    expect(url.get('name')).toBe('-')
  })
  for (const verb of ['PUT', 'PATCH', 'DELETE']) {
    it(`${verb}: the body's name and namespace`, () => {
      const url = query(resolveWriteTarget(REF, verb, body({ name: 'e1', namespace: 'zz-s3-ns' }), true))
      expect(url.get('namespace')).toBe('zz-s3-ns')
      expect(url.get('name')).toBe('e1')
    })
  }
})

describe('resolveWriteTarget: a read has no body that names an object', () => {
  for (const fromForm of [true, false]) {
    it(`GET keeps the ref's path exactly as it is (${fromForm ? 'a Form submit' : 'an action'})`, () => {
      expect(resolveWriteTarget(REF, 'GET', {}, fromForm)).toBe(REF)
      expect(resolveWriteTarget(REF, 'GET', undefined, fromForm)).toBe(REF)
      // A form whose own fields happen to be called `metadata` does not move the read either.
      expect(resolveWriteTarget(REF, 'GET', body({ name: 'typed', namespace: 'typed' }), fromForm)).toBe(REF)
    })
  }
})

describe('the ref never overwrites the identity the action\'s payload names', () => {
  const action = { id: 'a', payload: { kind: 'Event', metadata: { name: 'e1', namespace: 'zz-s3-ns' } }, resourceRefId: 'r', type: 'rest' } as never

  it('a ref payload naming another namespace fills what the action left out, but not the namespace', async () => {
    const built = await buildPayload(action, { metadata: { labels: { a: 'b' }, name: 'other', namespace: 'krateo-system' } }, undefined, () => Promise.resolve(''))
    expect(built.metadata).toEqual({ labels: { a: 'b' }, name: 'e1', namespace: 'zz-s3-ns' })
  })

  it('an action that names no identity still takes the ref\'s', async () => {
    const bare = { id: 'a', payload: { kind: 'Event' }, resourceRefId: 'r', type: 'rest' } as never
    const built = await buildPayload(bare, { metadata: { namespace: 'krateo-system' } }, undefined, () => Promise.resolve(''))
    expect(built.metadata?.namespace).toBe('krateo-system')
  })
})

describe('Revoke: DELETE of a RoleBinding in the row\'s namespace', () => {
  const REVOKE = '/call?apiVersion=rbac.authorization.k8s.io/v1&resource=rolebindings&name=-&namespace=krateo-system'

  it('the payload\'s name and namespace are exactly the object deleted', () => {
    const url = query(resolveWriteTarget(REVOKE, 'DELETE', body({ name: 'cap-ada-viewer', namespace: 'zz-s3-ns' }), false))
    expect(url.get('name')).toBe('cap-ada-viewer')
    expect(url.get('namespace')).toBe('zz-s3-ns')
    expect(url.get('apiVersion')).toBe('rbac.authorization.k8s.io/v1')
  })

  it('control: a ref that already carries the row\'s name and namespace, with no payload metadata, is returned unchanged', () => {
    const own = '/call?apiVersion=rbac.authorization.k8s.io/v1&resource=rolebindings&name=cap-bob-viewer&namespace=zz-s4-ns'
    expect(resolveWriteTarget(own, 'DELETE', undefined, false)).toBe(own)
    expect(resolveWriteTarget(own, 'DELETE', {}, false)).toBe(own)
  })
})
