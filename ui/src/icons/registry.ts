import { library } from '@fortawesome/fontawesome-svg-core'

import { STATIC_ICONS } from './staticIcons.generated'

/**
 * THE ICONS THE PORTAL CAN DRAW. `installIcons` (App.tsx, once) registers the icons the program carries; `loadEveryIcon` fetches the
 * rest, all at once, the first time `FontAwesomeIcon` is asked for a name that is not among them. Until `installIcons` ran (a test that
 * renders one component, a tool) the wrapper behaves exactly like the library's own component.
 */
let installed = false
let everyIconState: 'idle' | 'loading' | 'loaded' | 'failed' = 'idle'
let version = 0
const listeners = new Set<() => void>()

export const installIcons = (): void => {
  if (installed) { return }
  installed = true
  library.add(...STATIC_ICONS)
}

export const iconsInstalled = (): boolean => installed
export const everyIconLoaded = (): boolean => everyIconState === 'loaded'
export const everyIconFailed = (): boolean => everyIconState === 'failed'

export const subscribeIcons = (listener: () => void): (() => void) => {
  listeners.add(listener)

  return () => { listeners.delete(listener) }
}
export const iconsVersion = (): number => version

const notify = () => {
  version += 1
  for (const listener of listeners) { listener() }
}

/** Starts the one download (later calls share it). A failed download is forgotten, so the next ask tries again; the icon is not drawn meanwhile, as an unknown name never was. */
export const loadEveryIcon = (): void => {
  if (everyIconState === 'loading' || everyIconState === 'loaded') { return }
  everyIconState = 'loading'
  import('./allIcons').then(({ addEveryIcon }) => {
    addEveryIcon()
    everyIconState = 'loaded'
    notify()
  }).catch(() => {
    everyIconState = 'idle'
  })
}

/** Test seam. */
export const resetIconsForTests = (): void => {
  installed = false
  everyIconState = 'idle'
  version = 0
}
