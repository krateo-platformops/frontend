import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchObject } from '../../components/Agentiko/builderPublishStatus'
import { callRestActionStatus, callUpgradeImpactRA } from '../../components/Agentiko/previewBridge'
import { widgetExists } from '../PageBuilder/placeableWidgets'

import { readCrd } from './useCrdSchema'

/** An empty name or namespace would turn a read of one object into a list: nothing is asked, and it reads as not read. */
const request = vi.fn()
beforeEach(() => { vi.stubGlobal('fetch', request.mockResolvedValue(new Response('{}', { status: 200 }))) })
afterEach(() => {
  vi.unstubAllGlobals()
  request.mockReset()
})

const BASE = 'http://snowplow.test'

describe('reads with an empty name or namespace', () => {
  it.each([['', 'ns'], ['one', '']])('an object (name "%s", namespace "%s")', async (name, namespace) => {
    expect(await fetchObject(BASE, { apiVersion: 'v1', name, namespace, resource: 'things' })).toEqual({ kind: 'error', status: null })
    expect((await widgetExists(BASE, namespace, 'tables', name)).presence).toBe('unknown')
    expect(request).not.toHaveBeenCalled()
  })

  it('a RESTAction without a namespace', async () => {
    expect(await callRestActionStatus(BASE, '', 'render', '{}')).toHaveProperty('error')
    expect(await callUpgradeImpactRA(BASE, '', { toVersion: '1.0.0' } as never)).toHaveProperty('error')
    expect(request).not.toHaveBeenCalled()
  })

  it('a CRD without a name', async () => {
    expect(await readCrd(BASE, '')).toHaveProperty('error')
    expect(request).not.toHaveBeenCalled()
  })
})
