import type { RouteObject } from 'react-router'

import { isPublicPath } from '../public/publicPath'
import { isPlatformPath, PLATFORM_PATH_PREFIX } from '../transport/sameOriginPath'

/**
 * THE PATHS NO SHELL ROUTE MAY TAKE.
 *
 * - `/public/...` belongs to the public pages, which sit outside the signed-in shell (see RoutesProvider).
 * - `/_krateo/...` belongs to the platform: when the portal and its services answer on ONE address, the platform's services (snowplow
 *   first) are reached under it (`/_krateo/snowplow/...`), and the web server answers there before the portal's pages are ever asked. A page
 *   registered there (by a navigation entry or a Builder, which are data, written by people) would be a page nobody can open, a path
 *   that looks like a service, and a way to confuse the two. It is refused where routes are registered, and said so.
 *
 * Judged by transport/sameOriginPath.ts `isPlatformPath` (whole segments, any case, after one percent-decoding), the one definition.
 *
 * Drops the shell routes that would take a reserved address, naming each one.
 */
export const outsideReservedSpace = (routes: RouteObject[], source: string): RouteObject[] => routes.filter((route) => {
  if (isPublicPath(route.path)) {
    console.warn(`[routes] ignored the ${source} route "${route.path}": /public/… addresses belong to public pages, outside the signed-in shell.`)

    return false
  }
  if (isPlatformPath(route.path)) {
    console.warn(`[routes] ignored the ${source} route "${route.path}": ${PLATFORM_PATH_PREFIX}/… addresses belong to the platform's services, not to pages.`)

    return false
  }

  return true
})
