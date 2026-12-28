import { type ComponentType, type FunctionComponent, useEffect, useReducer, useState } from 'react'

import { WidgetLoading } from '../components/WidgetStates/WidgetStates'

/**
 * A widget whose code is fetched on first use, WITHOUT suspending.
 *
 * `lazy()` suspends, and React (19.x, react-dom FALLBACK_THROTTLE_MS) shows newly ready content only 300 ms after the last
 * placeholder it showed: a chart whose chunk arrived after 20 ms still appeared 300 ms after its skeleton (measured, 477 first visits
 * to /compositions: 304 ms at the fastest 5%). Here the loading state is an ordinary state: the same skeleton while the module loads,
 * the component drawn on the very next render once it is there, and straight away on every later mount.
 *
 * A failed load is thrown from render, as `lazy()` does, so it reaches the widget's error boundary (which reloads once after
 * a new version, "Failed to fetch dynamically imported module", utils/staleChunkReload.ts). It is NOT remembered: the boundary's
 * Retry mounts the widget again, and that mount asks for the module again.
 *
 * `.preload()` starts the fetch without rendering anything: the page's answer names its widgets before they mount, so their code can
 * travel in parallel with their data (hooks/prefetchChildren.ts).
 */
export type LazyWidget<P> = FunctionComponent<P> & {
  /** Start loading the module (once); never throws, a failure surfaces when the widget renders. */
  preload: () => void
  /** The same, and settles when the load has: for a caller that renders only once the code is there. */
  ready: () => Promise<void>
}

export const lazyWidget = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>, { atTop = false }: { atTop?: boolean } = {}): LazyWidget<P> => {
  let loaded: ComponentType<P> | undefined
  let pending: Promise<void> | undefined
  // One load at a time, shared by whoever asks while it runs; a failed one is forgotten, so the next to ask loads again.
  const start = (): Promise<void> => {
    pending ??= load().then(
      // No module and no error: the stale-build listener is reloading the page for this file (utils/staleChunkReload.ts stops the
      // bundler's error, and the import then answers nothing). Stay on the skeleton until the reload takes the page.
      (module: { default: ComponentType<P> } | undefined) => {
        if (!module) { return new Promise<void>(() => undefined) }
        loaded = module.default
        return undefined
      },
      (error: unknown) => {
        pending = undefined
        throw error
      },
    )
    return pending
  }
  // A mount that joins a load nobody was looking at (a preload) tries once more if it fails: a short network failure must not break a
  // widget that was only being fetched ahead.
  const forMount = (): Promise<void> => (pending ? pending.catch(start) : start())
  const Lazy = (props: P) => {
    const [, update] = useReducer((count: number) => count + 1, 0)
    const [failure, setFailure] = useState<{ error: unknown }>()
    useEffect(() => {
      // The module may have arrived between this render and this effect, which is likelier the earlier it is fetched: draw again at
      // once, or the skeleton would stay for good.
      if (loaded) {
        update()
        return undefined
      }
      let mounted = true
      void forMount().then(
        () => { if (mounted) { update() } },
        (error: unknown) => { if (mounted) { setFailure({ error }) } },
      )
      return () => { mounted = false }
    }, [])
    if (failure) { throw failure.error }
    if (loaded) {
      const Component = loaded
      return <Component {...props} />
    }
    return <WidgetLoading atTop={atTop} />
  }
  return Object.assign(Lazy, { preload: () => { start().catch(() => undefined) }, ready: start })
}
