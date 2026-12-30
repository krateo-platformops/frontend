import { describe, expect, it } from 'vitest'

import { buildNavModel } from './navModel'

/**
 * frontend#1522: two pages with one name in two namespaces. The sidebar's RESTAction names each ref by the page's name,
 * so both refs carry the id `home`; each entry must still open the page of its own namespace, not the first one.
 */
describe('nav — pages of the same name in different namespaces', () => {
  const pathOf = (namespace: string) => `/call?apiVersion=widgets.templates.krateo.io/v1beta1&resource=flexes&name=home&namespace=${namespace}`
  const resourcesRefs = {
    items: [
      { allowed: true, id: 'home', path: pathOf('demo-same-name-a'), payload: {}, verb: 'GET' as const },
      { allowed: true, id: 'home', path: pathOf('demo-same-name-b'), payload: {}, verb: 'GET' as const },
    ],
  }
  const items = [
    { label: 'Demo same name A', namespace: 'demo-same-name-a', order: 990, path: '/demo-same-name-a', resourceRefId: 'home' },
    { label: 'Demo same name B', namespace: 'demo-same-name-b', order: 991, path: '/demo-same-name-b', resourceRefId: 'home' },
  ]

  it('opens each page from the ref in its own namespace', () => {
    const { routes } = buildNavModel(items, resourcesRefs)

    expect(routes.map(({ endpoint, path }) => ({ endpoint, path }))).toEqual([
      { endpoint: pathOf('demo-same-name-a'), path: '/demo-same-name-a' },
      { endpoint: pathOf('demo-same-name-b'), path: '/demo-same-name-b' },
    ])
    expect(routes[1].resourceRef).toBe(resourcesRefs.items[1])
  })

  it('takes the first ref of that name when the item names no namespace', () => {
    const { routes } = buildNavModel([{ label: 'Home', order: 1, path: '/home', resourceRefId: 'home' }], resourcesRefs)

    expect(routes[0].endpoint).toBe(pathOf('demo-same-name-a'))
  })
})
