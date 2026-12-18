import { useEffect, useState } from 'react'

import { useWidgetTransport } from '../transport/widgetTransport'

/**
 * A widget's `publicSource`: the JSON at `path`, read over the transport's credential-less `get` (same allowlist as
 * the public POSTs). `data` is `undefined` until it arrives and for good when the read fails (404, network, not
 * JSON, a path off the allowlist): callers treat both as "the field is absent".
 *
 * No query client: the renderer runs in places that have none (and a widget with no `publicSource` must cost
 * nothing), so this is a plain effect. Widgets of one page that name the same path share ONE request.
 */
type Reads = Map<string, Promise<Record<string, unknown> | undefined>>
/** Per transport (its `get`), so a read is never shared across identities or installs. */
const readsOf = new WeakMap<object, Reads>()

export const usePublicSource = (path: string | undefined): Record<string, unknown> | undefined => {
  const { get } = useWidgetTransport()
  const [read, setRead] = useState<{ data: Record<string, unknown> | undefined; path: string } | undefined>()

  useEffect(() => {
    if (!path || !get) { return undefined }
    let live = true
    const reads: Reads = readsOf.get(get) ?? (new Map() as Reads)
    readsOf.set(get, reads)
    let pending = reads.get(path)
    if (!pending) {
      pending = get(path)
        .then(async (response) => {
          if (!response.ok) { return undefined }
          const body: unknown = await response.json()
          return typeof body === 'object' && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : undefined
        })
        .catch(() => undefined)
      reads.set(path, pending)
      // A failure is not remembered for good: the next page that names it tries again.
      void pending.then((data) => {
        if (data === undefined) { reads.delete(path) }
      })
      // A success is read once a minute at most, not once per widget.
      setTimeout(() => { reads.delete(path) }, 60_000)
    }
    void pending.then((data) => {
      if (live) { setRead({ data, path }) }
    })
    return () => { live = false }
  }, [path, get])

  return read && read.path === path ? read.data : undefined
}
