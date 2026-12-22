import { type ComponentType, type FunctionComponent, useEffect, useReducer } from 'react'

import { WidgetLoading } from '../components/WidgetStates/WidgetStates'

/**
 * A widget whose code is fetched on first use, WITHOUT suspending.
 *
 * `lazy()` suspends, and React (19.x, react-dom FALLBACK_THROTTLE_MS) shows newly ready content only 300 ms after the last
 * placeholder it showed: a chart whose chunk arrived after 20 ms still appeared 300 ms after its skeleton (measured, 477 first visits
 * to /compositions: 304 ms at the fastest 5%). Here the loading state is an ordinary state: the same skeleton while the module loads,
 * the component drawn on the very next render once it is there, and straight away on every later mount.
 *
 * A failed load is kept and thrown from render, as `lazy()` does, so it reaches the widget's error boundary (which reloads once after
 * a new version, "Failed to fetch dynamically imported module", utils/staleChunkReload.ts).
 *
 * `.preload()` starts the fetch without rendering anything: the page's answer names its widgets before they mount, so their code can
 * travel in parallel with their data (hooks/prefetchChildren.ts).
 */
export type LazyWidget<P> = FunctionComponent<P> & {
  /** Start loading the module (once); never throws, a failure surfaces when the widget renders. */
  preload: () => void
}

export const lazyWidget = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>): LazyWidget<P> => {
  let loaded: ComponentType<P> | undefined
  let failure: { error: unknown } | undefined
  let pending: Promise<void> | undefined
  const start = (): Promise<void> => {
    pending ??= load().then(
      (module) => { loaded = module.default },
      (error: unknown) => { failure = { error } },
    )
    return pending
  }
  const Lazy = (props: P) => {
    const [, update] = useReducer((count: number) => count + 1, 0)
    useEffect(() => {
      if (loaded || failure) { return undefined }
      let mounted = true
      void start().then(() => {
        if (mounted) { update() }
      })
      return () => { mounted = false }
    }, [])
    if (failure) { throw failure.error }
    if (loaded) {
      const Component = loaded
      return <Component {...props} />
    }
    return <WidgetLoading />
  }
  return Object.assign(Lazy, { preload: () => { void start() } })
}
