import { describe, expect, it } from 'vitest'

import { headerContextEndpoint } from './headerContextEndpoint'

describe('headerContextEndpoint', () => {
  it('is the header-context flex in INIT\'s namespace', () => {
    expect(headerContextEndpoint('/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=tenant-a'))
      .toBe('/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=header-context&namespace=tenant-a')
  })

  it('falls back to krateo-system when INIT names no namespace, or is not set', () => {
    const fallback = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=header-context&namespace=krateo-system'
    expect(headerContextEndpoint('/call?resource=layouts&name=app-shell')).toBe(fallback)
    expect(headerContextEndpoint(undefined)).toBe(fallback)
  })
})
