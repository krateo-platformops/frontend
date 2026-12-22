import { describe, expect, it } from 'vitest'

import { offerableRoutes } from './routePath'

const route = (path: string) => ({ path, resourceRefId: path })

describe('offerableRoutes', () => {
  it('leaves out the pages the identity was refused, a templated one by the router\'s matching, and keeps the rest in order', () => {
    const routes = [route('/dashboard'), route('/billing'), route('/agents/{name}'), route('/compositions')]
    const denied = [{ path: '/billing', title: 'Billing' }, { path: '/agents/{name}', title: 'Agent' }]
    expect(offerableRoutes(routes, denied).map((item) => item.path)).toEqual(['/dashboard', '/compositions'])
  })

  it('offers everything when nothing was refused (an unchecked page is not a refused one)', () => {
    const routes = [route('/dashboard'), route('/billing')]
    expect(offerableRoutes(routes, [])).toEqual(routes)
  })
})
