/**
 * After a frontend roll, a tab still running the previous build asks for lazily imported chunks
 * whose hashed names no longer exist (index.html is no-cache, assets are immutable), so the
 * import fails. Reload ONCE to pick up the new build. The guard lives in sessionStorage, keyed by
 * the failed chunk URL, so it survives the reload itself (no loop) while a later roll, which
 * names different chunks, can reload again. If storage is unusable we do not reload at all.
 */

const KEY_PREFIX = 'krateo:stale-chunk-reload:'

// Chromium / Firefox / Safari wording for a failed dynamic import.
const CHUNK_FAILURE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof TypeError && CHUNK_FAILURE.test(error.message)
}

function chunkUrlOf(error: Error): string {
  return /https?:\/\/[^\s'")]+/.exec(error.message)?.[0] ?? 'unknown-chunk'
}

/**
 * Reloads the page once for a genuine chunk-fetch failure. Returns true when it reloaded.
 * Anything else (other errors, second failure for the same chunk, storage unavailable) returns
 * false and leaves the caller to show its normal error.
 */
export function reloadOnceOnStaleChunk(error: unknown): boolean {
  if (!isChunkLoadError(error)) {
    return false
  }
  const chunk = chunkUrlOf(error as Error)
  const key = KEY_PREFIX + chunk
  try {
    if (window.sessionStorage.getItem(key) !== null) {
      return false
    }
    window.sessionStorage.setItem(key, String(Date.now()))
  } catch {
    return false
  }
  // eslint-disable-next-line no-console -- support breadcrumb; the page is about to reload
  console.info(`Reloading once: chunk ${chunk} is missing, the portal was rolled since this tab loaded.`)
  window.location.reload()
  return true
}

export function installStaleChunkReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnceOnStaleChunk((event as Event & { payload?: unknown }).payload)) {
      event.preventDefault()
    }
  })
}
