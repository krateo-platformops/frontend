import { describe, expect, it } from 'vitest'

import { navEndpoint } from '../components/Shell/NavRoutesPrefetch'

import { widgetQueryKey } from './widgetRequest'

// The Menu's /call as the shell's startup read has it (config api.NAV, chart default) and as the
// sider's resourcesRefs `path` has it, in the form snowplow emits: apiVersion first, its `/` encoded.
const NAV = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'
const SIDER_REF_PATH = '/call?apiVersion=widgets.templates.krateo.io%2Fv1beta1&resource=menus&name=sidebar-nav&namespace=krateo-system'

describe('widgetQueryKey: one widget, one key, however its /call endpoint is spelled', () => {
  it('the NAV read and the sider ref to the same Menu share a key (else the Menu is read twice)', () => {
    expect(widgetQueryKey(navEndpoint(NAV)!, '')).toEqual(widgetQueryKey(SIDER_REF_PATH, ''))
  })

  it('parameter order and the encoding of the apiVersion slash do not matter', () => {
    const spellings = [
      '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=n&namespace=ns',
      '/call?apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=n&namespace=ns&resource=menus',
      '/call?namespace=ns&name=n&resource=menus&apiVersion=widgets.templates.krateo.io%2Fv1beta1',
    ]
    expect(new Set(spellings.map((endpoint) => JSON.stringify(widgetQueryKey(endpoint, '')))).size).toBe(1)
  })

  it('different widgets, pages or extras keep different keys', () => {
    expect(widgetQueryKey('/call?resource=menus&name=a', '')).not.toEqual(widgetQueryKey('/call?resource=menus&name=b', ''))
    expect(widgetQueryKey('/call?resource=tables&name=a&page=1', '')).not.toEqual(widgetQueryKey('/call?resource=tables&name=a&page=2', ''))
    expect(widgetQueryKey('/call?resource=menus&name=a', '{"q":"1"}')).not.toEqual(widgetQueryKey('/call?resource=menus&name=a', ''))
    expect(widgetQueryKey('/call?resource=menus&name=a', '', 2)).not.toEqual(widgetQueryKey('/call?resource=menus&name=a', '', 3))
  })

  it('an endpoint that is not a /call read is its own key, untouched', () => {
    expect(widgetQueryKey('/other?b=1&a=2', '')).toEqual(['widgets', '/other?b=1&a=2', ''])
  })
})
