import { useCallback, useEffect, useState } from 'react'

import { PublicPostRefused } from '../transport/allowlistedPost'
import { useWidgetTransport } from '../transport/widgetTransport'

/*
 * A widget's `publicSource`: the JSON at `path`, read over the transport's credential-less `get` (same allowlist as
 * the public POSTs). `data` is `undefined` until it arrives and for good when the read fails (404, network, not
 * JSON, a path off the allowlist): callers treat both as "the field is absent".
 *
 * No query client: the renderer runs in places that have none (and a widget with no `publicSource` must cost
 * nothing), so this is a plain effect.
 */
/**
 * What the read came to, beyond its data: `down` is a CLEAR failure of the service (404, a 5xx, no answer at all, or an answer that is not
 * JSON: a start page where the route does not exist answers 200 with HTML), `busy` a 429 (it is there and asks to be left alone: no automatic
 * new read), `ok` an answer, and `unclear` anything else (another 4xx, a path off the allowlist, JSON that is not an object). A form that
 * needs the source's texts is held back by all of them but `ok`; one that merely wants the service to answer only by `down`.
 */
export type SourceVerdict = 'busy' | 'down' | 'ok' | 'unclear'

export interface SourceRead {
  data: Record<string, unknown> | undefined
  verdict: SourceVerdict
}

type Reads = Map<string, Promise<SourceRead>>
/** Per transport (its `get`), so a read is never shared across identities or installs. */
const readsOf = new WeakMap<object, Reads>()

const verdictOfStatus = (status: number): SourceVerdict => {
  if (status === 404 || status >= 500) { return 'down' }
  if (status === 429) { return 'busy' }
  return 'unclear'
}

/** The read itself: never rejects, every way it can end is a `SourceRead`. */
const readSource = async (get: NonNullable<ReturnType<typeof useWidgetTransport>['get']>, path: string): Promise<SourceRead> => {
  try {
    const response = await get(path)
    if (!response.ok) {
      // The body of a refusal is never read: let go of it, so a body that is large or never ends does not keep one of the origin's connections busy.
      void response.body?.cancel().catch(() => undefined)
      return { data: undefined, verdict: verdictOfStatus(response.status) }
    }
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? { data: body as Record<string, unknown>, verdict: 'ok' } : { data: undefined, verdict: 'unclear' }
  } catch (error) {
    // The allowlist refused it: nothing was sent, so nothing is known about the service. Any other failure is no answer, and so is a body that is
    // not JSON (the start page a gateway serves for a path it does not route).
    return { data: undefined, verdict: error instanceof PublicPostRefused ? 'unclear' : 'down' }
  }
}

type SourceGet = NonNullable<ReturnType<typeof useWidgetTransport>['get']>

/**
 * THE ONE READ of `path` through this transport's `get`, shared by everyone who asks within the minute: the widgets that name it and the read-ahead
 * that decides whether a widget's children are worth reading (prefetchChildren). Never rejects. A failure is not remembered: the next ask tries again.
 */
export const sharedSourceRead = (get: SourceGet, path: string): Promise<SourceRead> => {
  const reads: Reads = readsOf.get(get) ?? (new Map() as Reads)
  readsOf.set(get, reads)
  let pending = reads.get(path)
  if (!pending) {
    pending = readSource(get, path)
    reads.set(path, pending)
    void pending.then((result) => {
      if (result.data === undefined) { reads.delete(path) }
    })
    // A success is read once a minute at most, not once per widget.
    setTimeout(() => { reads.delete(path) }, 60_000)
  }
  return pending
}

/**
 * The read of `path` and its verdict, or undefined while it is loading (and for no path). Widgets of one page that name the same path share ONE request.
 *
 * While the verdict is `down` the read is made again when the window gets the focus or the connection comes back (`online`), and `retry` makes it
 * on demand: a service that was away for a moment does not leave a page locked for good. No timer: it reads when the person or the browser says
 * something changed. Two widgets on one path share the one new read. A read made again that fails keeps the verdict; one that answers lifts it.
 */
export const usePublicSourceRead = (path: string | undefined): (SourceRead & { reload: () => Promise<SourceRead | undefined>; retry: () => void }) | undefined => {
  const { get } = useWidgetTransport()
  const [read, setRead] = useState<{ path: string; result: SourceRead } | undefined>()
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setAttempt((count) => count + 1) }, [])

  useEffect(() => {
    if (!path || !get) { return undefined }
    let live = true
    const pending = sharedSourceRead(get, path)
    void pending.then((result) => {
      if (live) { setRead({ path, result }) }
    })
    return () => { live = false }
  }, [path, get, attempt])

  const down = read !== undefined && read.path === path && read.result.verdict === 'down'
  useEffect(() => {
    if (!down) { return undefined }
    window.addEventListener('focus', retry)
    window.addEventListener('online', retry)
    return () => {
      window.removeEventListener('focus', retry)
      window.removeEventListener('online', retry)
    }
  }, [down, retry])

  /**
   * A fresh read now, bypassing what the page holds, for an answer that says the source has changed (a service refusing what the form
   * showed). One that answers replaces what the page had; one that fails keeps it. The promise says how it ended.
   */
  const reload = useCallback(async (): Promise<SourceRead | undefined> => {
    if (!path || !get) { return undefined }
    const reads: Reads = readsOf.get(get) ?? (new Map() as Reads)
    readsOf.set(get, reads)
    const pending = readSource(get, path)
    reads.set(path, pending)
    const result = await pending
    if (result.data === undefined) {
      if (reads.get(path) === pending) { reads.delete(path) }
      return result
    }
    setTimeout(() => {
      if (reads.get(path) === pending) { reads.delete(path) }
    }, 60_000)
    setRead({ path, result })
    return result
  }, [path, get])

  return read && read.path === path ? { ...read.result, reload, retry } : undefined
}

/** A widget's `publicSource`: the JSON at `path`, or undefined while loading and for good when the read failed. */
export const usePublicSource = (path: string | undefined): Record<string, unknown> | undefined => usePublicSourceRead(path)?.data
