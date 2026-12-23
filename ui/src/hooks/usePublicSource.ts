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
 * What the read came to, beyond its data: `down` is a CLEAR failure of the service (404, a 5xx, or no answer at all), `ok` an answer,
 * and `unclear` anything else (429 = busy, another 4xx, a path off the allowlist, a body that is not a JSON object). Only `down` may
 * hold a person back: a service that is merely busy or answered oddly is not known to be absent.
 */
export type SourceVerdict = 'down' | 'ok' | 'unclear'

export interface SourceRead {
  data: Record<string, unknown> | undefined
  verdict: SourceVerdict
}

type Reads = Map<string, Promise<SourceRead>>
/** Per transport (its `get`), so a read is never shared across identities or installs. */
const readsOf = new WeakMap<object, Reads>()

const verdictOfStatus = (status: number): SourceVerdict => {
  if (status === 404 || status >= 500) { return 'down' }
  return 'unclear'
}

/** The read itself: never rejects, every way it can end is a `SourceRead`. */
const readSource = async (get: NonNullable<ReturnType<typeof useWidgetTransport>['get']>, path: string): Promise<SourceRead> => {
  try {
    const response = await get(path)
    if (!response.ok) { return { data: undefined, verdict: verdictOfStatus(response.status) } }
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? { data: body as Record<string, unknown>, verdict: 'ok' } : { data: undefined, verdict: 'unclear' }
  } catch (error) {
    // The allowlist refused it: nothing was sent, so nothing is known about the service. Any other failure is no answer.
    return { data: undefined, verdict: error instanceof PublicPostRefused || error instanceof SyntaxError ? 'unclear' : 'down' }
  }
}

/**
 * The read of `path` and its verdict, or undefined while it is loading (and for no path). Widgets of one page that name the same path share ONE request.
 *
 * While the verdict is `down` the read is made again when the window gets the focus or the connection comes back (`online`), and `retry` makes it
 * on demand: a service that was away for a moment does not leave a page locked for good. No timer: it reads when the person or the browser says
 * something changed. Two widgets on one path share the one new read. A read made again that fails keeps the verdict; one that answers lifts it.
 */
export const usePublicSourceRead = (path: string | undefined): (SourceRead & { retry: () => void }) | undefined => {
  const { get } = useWidgetTransport()
  const [read, setRead] = useState<{ path: string; result: SourceRead } | undefined>()
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setAttempt((count) => count + 1) }, [])

  useEffect(() => {
    if (!path || !get) { return undefined }
    let live = true
    const reads: Reads = readsOf.get(get) ?? (new Map() as Reads)
    readsOf.set(get, reads)
    let pending = reads.get(path)
    if (!pending) {
      pending = readSource(get, path)
      reads.set(path, pending)
      // A failure is not remembered for good: the next page that names it tries again.
      void pending.then((result) => {
        if (result.data === undefined) { reads.delete(path) }
      })
      // A success is read once a minute at most, not once per widget.
      setTimeout(() => { reads.delete(path) }, 60_000)
    }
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

  return read && read.path === path ? { ...read.result, retry } : undefined
}

/** A widget's `publicSource`: the JSON at `path`, or undefined while loading and for good when the read failed. */
export const usePublicSource = (path: string | undefined): Record<string, unknown> | undefined => usePublicSourceRead(path)?.data
