/**
 * THE ONE STEP AFTER A PUBLISH — what happens next, once the change request merges. The publish status
 * follows the platform's stages up to "every file committed" (awaiting merge); nothing in it says the
 * change request merged, so the step is only SAID, as "once it merges", and never offered as a link
 * before there is a merge to act on. It names only a page this person can open: a route of their own
 * navigation (menuRoutes), never one that would 404 or be forbidden for them.
 *
 * A blueprint: onboard it where onboarding is offered (administrators), else Blueprints, where it is
 * installed and a composition is created from it. Other kinds name no next step.
 */
import { matchPath } from 'react-router'

import type { AppMessageKey } from '../../i18n'

export interface NextStep {
  message: AppMessageKey
}

export const ONBOARD_ROUTE = '/blueprints/onboard'
export const BLUEPRINTS_ROUTE = '/blueprints'

const hasRoute = (routes: readonly { path: string }[], route: string): boolean =>
  routes.some((entry) => matchPath(entry.path, route) !== null)

export const nextStepAfterMerge = (draftKind: string, menuRoutes: readonly { path: string }[]): NextStep | null => {
  if (draftKind !== 'blueprint') { return null }
  if (hasRoute(menuRoutes, ONBOARD_ROUTE)) {
    return { message: 'app.builder.host.next-onboard' }
  }
  if (hasRoute(menuRoutes, BLUEPRINTS_ROUTE)) {
    return { message: 'app.builder.host.next-create' }
  }
  return null
}
