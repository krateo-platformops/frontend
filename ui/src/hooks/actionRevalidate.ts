/**
 * Background re-invalidation delays (ms) after a successful mutating rest action.
 * snowplow can read the just-written object through an informer/watch-cache that
 * lags the write, so the single immediate refetch can land on pre-write state.
 * These staggered background refetches converge the UI without a manual refresh;
 * the spread covers both fast and slow (loaded-node) propagation.
 */
export const POST_WRITE_REVALIDATE_DELAYS_MS = [800, 2200]

/** What the schedule needs from the action context. */
interface RevalidateContext {
  invalidateQueries: () => Promise<unknown>
  registerCleanup: (cleanup: () => void) => void
}

/**
 * Read-after-write coherence: the immediate invalidate after a write can refetch PRE-write state, so the UI looks
 * unchanged until a manual refresh. Schedule a couple of background re-invalidations to converge it once the write
 * has propagated: no skeleton flash (the data already exists, so these refetch in the background). Cleared if the
 * widget unmounts first.
 */
export const schedulePostWriteRevalidation = (ctx: RevalidateContext): void => {
  for (const delay of POST_WRITE_REVALIDATE_DELAYS_MS) {
    const timer = setTimeout(() => { void ctx.invalidateQueries() }, delay)
    ctx.registerCleanup(() => { clearTimeout(timer) })
  }
}
