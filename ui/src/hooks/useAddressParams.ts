import { useCallback, useRef } from 'react'
import { type NavigateOptions, useNavigate, useSearchParams } from 'react-router'

/** What a writer does to the address's parameters: it gets the current ones and returns the ones to write. */
export type AddressUpdate = (current: URLSearchParams) => URLSearchParams

/**
 * What was written and has not reached the address yet, with the address it was written FROM. The router lands a
 * navigation a moment after `navigate` is called, so a second write in the same turn would start from the old address
 * and drop the first; it starts from this. It counts only until the turn ends, and only while the address is still the one the write started from.
 */
let pending: { from: string; to: string } | null = null

/** The parameters the address holds NOW, as a writer must start from them. */
const currentSearch = (routed: string): { effective: string; real: string } => {
  // The browser's router keeps an index in the history state (the router never does that in memory, in a test): the
  // address bar is then the truth. A part of the page rewrites it behind the router's back (the Tabs write `?tab=`
  // with `history.replaceState` so nothing is fetched again), and the router's own copy of the address misses that.
  const state: unknown = typeof window === 'undefined' ? null : window.history.state
  const browserRouted = typeof state === 'object' && state !== null && typeof (state as { idx?: unknown }).idx === 'number'
  const real = new URLSearchParams(browserRouted ? window.location.search : routed).toString()

  return { effective: pending !== null && pending.from === real ? pending.to : real, real }
}

/**
 * THE ONE WAY a widget writes parameters into the address (every `?x=` a control keeps: a range, a choice, a search,
 * a sort). It starts from the address as it is at the moment of writing, not from the router's earlier copy, so a
 * parameter another part of the page wrote (`tab`) is kept; two writes in the same turn both land; nothing is
 * written when nothing changed. Reading stays with `useSearchParams`. `tab` still stays out of the queries a widget
 * makes (useWidgetQuery), so a write here causes no extra request. addressParams.guard.test.ts fails for a direct
 * `setSearchParams` anywhere else.
 */
export const useAddressParams = (): ((update: AddressUpdate | URLSearchParams, options?: NavigateOptions) => void) => {
  const navigate = useNavigate()
  // Only to know the router's own copy of the address, for where the browser's is not the truth (a test, a preview).
  const [routedParams] = useSearchParams()
  const routed = useRef('')
  routed.current = routedParams.toString()

  return useCallback((update, options) => {
    const { effective, real } = currentSearch(routed.current)
    const base = new URLSearchParams(effective)
    const next = typeof update === 'function' ? update(new URLSearchParams(base)) : new URLSearchParams(update)
    const text = next.toString()
    if (text === base.toString()) { return }
    const written = { from: real, to: text }
    pending = written
    // Only for the rest of this turn: what the router has landed by then is read from the address itself.
    queueMicrotask(() => {
      if (pending === written) { pending = null }
    })
    void navigate(`?${text}`, options)
  }, [navigate])
}
