import { useEffect, useSyncExternalStore } from 'react'

import { iconsVersion, loadEveryIcon, subscribeIcons } from './registry'

/**
 * For a component that looks an icon up by itself: it re-renders when the file with every icon has arrived (so the lookup is made again),
 * and, while `wanted` is true (the lookup found nothing and the file is not there yet), asks for that file.
 */
export const useEveryIconWhen = (wanted: boolean, name?: unknown): void => {
  useSyncExternalStore(subscribeIcons, iconsVersion)
  useEffect(() => {
    if (wanted) {
      // For whoever keeps the list of carried icons (scripts/static-icons.charts.txt): this name made the page fetch the file with every icon.
      // eslint-disable-next-line no-console -- a breadcrumb for whoever keeps the list; debug level, hidden by default
      console.debug('icons: not carried by the program, fetching the rest:', name)
      loadEveryIcon()
    }
  }, [wanted, name])
}
