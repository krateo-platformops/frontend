// @vitest-environment jsdom
/**
 * A name or namespace is put into a `/call` address as ONE value: whatever it holds, it arrives as that name and adds no
 * other parameter. What the confirmation shows is read back from the very address that is sent. A normal name reads as before.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { parseTargetFromPath } from '../components/BlastRadius/buildBlastRadius'
import { substituteEndpointParams } from '../context/RoutesContext'
import { getResourceEndpoint } from '../utils/utils'

import { restAction } from './__fixtures__/restAction'
import { resolveWriteTarget, updateNameNamespace } from './actionUrls'
import { type ActionContext, dispatchAction } from './useHandleActions'

const REF_PATH = '/call?apiVersion=v1&resource=configmaps&name=ref&namespace=own'
const HOSTILE = ['x&namespace=other', 'a#b', 'a?b', '100%', 'a%26b', 'a+b', 'two words', 'a/b', 'Zürich-Öl', 'café', 'x=y']
const query = (path: string) => new URLSearchParams(path.slice(path.indexOf('?') + 1))

describe.each(HOSTILE)('the name "%s"', (name) => {
  it.each([
    ['a write', () => updateNameNamespace(REF_PATH, name, 'own')],
    ['a form write', () => resolveWriteTarget(REF_PATH, 'PUT', { metadata: { name, namespace: 'own' } }, true)],
    ['a row write', () => resolveWriteTarget(REF_PATH, 'DELETE', { metadata: { name } }, false)],
    ['a read', () => getResourceEndpoint({ apiVersion: 'v1', name, namespace: 'own', resource: 'configmaps' })],
    ['a page address', () => substituteEndpointParams('/call?resource=configmaps&apiVersion=v1&name={name}&namespace=own', { name })],
  ])('arrives as one name in %s, and the target does not move', (_what, build) => {
    const path = build()
    expect(query(path).getAll('name')).toEqual([name])
    expect(query(path).getAll('namespace')).toEqual(['own'])
    expect(path).not.toContain('#')
    expect(path.split('?')).toHaveLength(2)
    expect(parseTargetFromPath(path)).toMatchObject({ name, namespace: 'own' })
  })

  it('arrives as one namespace', () => {
    const path = updateNameNamespace(REF_PATH, 'ref', name)
    expect(query(path).getAll('namespace')).toEqual([name])
    expect(query(path).getAll('name')).toEqual(['ref'])
  })
})

describe('a normal name', () => {
  it.each(['web-1', 'my.app', '-', 'system:controller', 'ada@example.com'])('gives the same address as before: %s', (name) => {
    expect(updateNameNamespace(REF_PATH, name, 'own')).toBe(`/call?apiVersion=v1&resource=configmaps&name=${name}&namespace=own`)
    expect(getResourceEndpoint({ apiVersion: 'v1', name, namespace: 'own', resource: 'configmaps' })).toBe(`/call?resource=configmaps&apiVersion=v1&name=${name}&namespace=own`)
  })

  it('gives the same page read from the address as before', () => {
    expect(substituteEndpointParams('/call?resource=flexes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name={name}&namespace={namespace}', { name: 'my.app', namespace: 'team-a' }))
      .toBe('/call?resource=flexes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=my.app&namespace=team-a')
  })

  it('replaces a name already written encoded, and each parameter is there once', () => {
    const path = updateNameNamespace(updateNameNamespace(REF_PATH, 'two words', 'a&b'), 'next', 'own')
    expect(query(path).getAll('name')).toEqual(['next'])
    expect(query(path).getAll('namespace')).toEqual(['own'])
  })

  it('is not encoded twice: a name already encoded in the ref stays the same name', () => {
    const encoded = updateNameNamespace(REF_PATH, 'two words', 'own')
    expect(resolveWriteTarget(encoded, 'DELETE', {}, false)).toBe(encoded)
    expect(query(resolveWriteTarget(encoded, 'DELETE', { metadata: { namespace: 'next' } }, false)).get('name')).toBe('two words')
  })
})

describe('the confirmation and the request name the same target', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('for a name that would otherwise change the namespace', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      urls.push(url)
      return Promise.resolve({ headers: new Headers(), ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response)
    }))
    const confirm = vi.fn((_radius: unknown) => Promise.resolve(true))
    const ctx: ActionContext = {
      apiBaseUrl: 'http://sp',
      closeDrawer: vi.fn(),
      confirm,
      eventsBaseUrl: 'http://ev',
      getAccessToken: () => 'tok',
      invalidateQueries: () => Promise.resolve(),
      message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
      navigate: vi.fn(),
      notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
      openDrawer: vi.fn(),
      openModal: vi.fn(),
      provenanceEnabled: false,
      registerCleanup: vi.fn(),
      reloadRoutes: vi.fn(),
      resolveJq: vi.fn(),
      setLoading: vi.fn(),
      subscribeSse: () => () => undefined,
      supportsCallProvenance: () => Promise.resolve(false),
    }
    const name = 'x&namespace=other'
    const ref = { allowed: true, id: 'ref', path: REF_PATH, payload: { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name, namespace: 'own' } }, verb: 'PUT' as const }

    await dispatchAction(restAction({}), { customPayload: {}, resourcesRefs: { items: [ref] } }, ctx)

    expect(urls).toHaveLength(1)
    expect(query(urls[0]).getAll('name')).toEqual([name])
    expect(query(urls[0]).getAll('namespace')).toEqual(['own'])
    expect(JSON.stringify(confirm.mock.calls[0][0])).toContain('"name":"x&namespace=other"')
    expect(JSON.stringify(confirm.mock.calls[0][0])).toContain('"namespace":"own"')
  })
})
