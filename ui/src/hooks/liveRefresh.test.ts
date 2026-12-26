import { afterEach, describe, expect, it, vi } from 'vitest'

import { involvedObjectMatchesWatch, LiveRefreshRegistry, type InvolvedObject, type WatchMatcher } from './liveRefresh'

// The real cdn-edge DemoClaim event from the SSE stream.
const cdnEdge: InvolvedObject = {
  apiVersion: 'composition.krateo.io/v1alpha1',
  kind: 'DemoClaim',
  name: 'cdn-edge',
  namespace: 'krateo-system',
  uid: 'c04983bc-468b-4e51-8639-06865fad71a0',
}

describe('involvedObjectMatchesWatch', () => {
  it('kind-level watch (no name) matches any object of that GVK — list/aggregate widgets', () => {
    const watch: WatchMatcher[] = [{ apiVersion: 'composition.krateo.io/v1alpha1', kind: 'DemoClaim' }]
    expect(involvedObjectMatchesWatch(cdnEdge, watch)).toBe(true)
    expect(involvedObjectMatchesWatch({ ...cdnEdge, name: 'postgres-prod-eu' }, watch)).toBe(true)
  })

  it('does not match a different kind or apiVersion', () => {
    expect(involvedObjectMatchesWatch(cdnEdge, [{ apiVersion: 'composition.krateo.io/v1alpha1', kind: 'Rancherinstaller' }])).toBe(false)
    expect(involvedObjectMatchesWatch(cdnEdge, [{ apiVersion: 'composition.krateo.io/v0-1-0', kind: 'DemoClaim' }])).toBe(false)
  })

  it('namespace-scoped watch matches only in that namespace', () => {
    const watch: WatchMatcher[] = [{ apiVersion: 'composition.krateo.io/v1alpha1', kind: 'DemoClaim', namespace: 'krateo-system' }]
    expect(involvedObjectMatchesWatch(cdnEdge, watch)).toBe(true)
    expect(involvedObjectMatchesWatch({ ...cdnEdge, namespace: 'other' }, watch)).toBe(false)
  })

  it('object-level watch (name set) matches only that object — detail widgets', () => {
    const watch: WatchMatcher[] = [{ apiVersion: 'composition.krateo.io/v1alpha1', kind: 'DemoClaim', name: 'cdn-edge', namespace: 'krateo-system' }]
    expect(involvedObjectMatchesWatch(cdnEdge, watch)).toBe(true)
    expect(involvedObjectMatchesWatch({ ...cdnEdge, name: 'cloudsql-legacy' }, watch)).toBe(false)
  })

  it('a list of matchers matches if ANY matches', () => {
    const watch: WatchMatcher[] = [
      { apiVersion: 'composition.krateo.io/v0-1-0', kind: 'Rancherinstaller' },
      { apiVersion: 'composition.krateo.io/v1alpha1', kind: 'DemoClaim', name: 'cdn-edge' },
    ]
    expect(involvedObjectMatchesWatch(cdnEdge, watch)).toBe(true)
  })

  it('an empty watch list never matches (inert widget)', () => {
    expect(involvedObjectMatchesWatch(cdnEdge, [])).toBe(false)
  })
})

describe('LiveRefreshRegistry', () => {
  const demoClaim: WatchMatcher = { apiVersion: 'composition.krateo.io/v1alpha1', kind: 'DemoClaim' }

  afterEach(() => { vi.useRealTimers() })

  it('invalidates a widget whose watch matches the event (leading edge, immediate)', () => {
    const registry = new LiveRefreshRegistry()
    const invalidate = vi.fn()
    registry.register([demoClaim], invalidate)
    registry.handleEvent(cdnEdge)
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('ignores events the widget does not watch', () => {
    const registry = new LiveRefreshRegistry()
    const invalidate = vi.fn()
    registry.register([{ apiVersion: 'composition.krateo.io/v0-1-0', kind: 'Rancherinstaller' }], invalidate)
    registry.handleEvent(cdnEdge)
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('stops invalidating after unregister', () => {
    const registry = new LiveRefreshRegistry()
    const invalidate = vi.fn()
    const unregister = registry.register([demoClaim], invalidate)
    unregister()
    registry.handleEvent(cdnEdge)
    expect(invalidate).not.toHaveBeenCalled()
  })

  const flush = async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  }

  /** A read the test settles by hand. */
  const makeReads = () => {
    const settle: Array<() => void> = []
    const refetch = vi.fn(() => new Promise<void>((resolve) => { settle.push(resolve) }))
    const finish = async () => {
      settle.shift()?.()
      await flush()
    }

    return { finish, refetch }
  }

  it('reads at once for an event with no read running, and asks the read not to cancel a running one', () => {
    const { refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    expect(refetch).toHaveBeenCalledWith({ cancelRefetch: false })
  })

  it('an event during a running read leads to exactly ONE more read when it ends, no timer', async () => {
    vi.useFakeTimers()
    const { finish, refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    registry.handleEvent(cdnEdge)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
    await finish()
    expect(refetch).toHaveBeenCalledTimes(2)
    await finish()
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('a burst of ten events during one read gives one more read, not ten', async () => {
    const { finish, refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    Array.from({ length: 10 }).forEach(() => registry.handleEvent(cdnEdge))
    await finish()
    await finish()
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('an event just after the read ended reads at once (no window left over)', async () => {
    const { finish, refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    await finish()
    registry.handleEvent(cdnEdge)
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('an event while a read of ANOTHER trigger runs leads to one more read after it', async () => {
    const { finish, refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch, () => true)
    registry.handleEvent(cdnEdge)
    expect(refetch).toHaveBeenCalledTimes(1)
    await finish()
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('a widget that ended (hidden tab, left page, ended sign-in) gets no read owed', async () => {
    const { finish, refetch } = makeReads()
    const registry = new LiveRefreshRegistry()
    const unregister = registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    registry.handleEvent(cdnEdge)
    unregister()
    await finish()
    expect(refetch).toHaveBeenCalledTimes(1)
    registry.handleEvent(cdnEdge)
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('a failed read still lets the owed read run', async () => {
    const calls: Array<() => void> = []
    const refetch = vi.fn(() => new Promise<void>((_resolve, reject) => { calls.push(() => reject(new Error('x'))) }))
    const registry = new LiveRefreshRegistry()
    registry.register([demoClaim], refetch)
    registry.handleEvent(cdnEdge)
    registry.handleEvent(cdnEdge)
    calls.shift()?.()
    await flush()
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('routes one event to every matching widget', () => {
    const registry = new LiveRefreshRegistry()
    const invalidateA = vi.fn()
    const invalidateB = vi.fn()
    registry.register([demoClaim], invalidateA)
    registry.register([{ ...demoClaim, name: 'cdn-edge', namespace: 'krateo-system' }], invalidateB)
    registry.handleEvent(cdnEdge)
    expect(invalidateA).toHaveBeenCalledTimes(1)
    expect(invalidateB).toHaveBeenCalledTimes(1)
  })
})
