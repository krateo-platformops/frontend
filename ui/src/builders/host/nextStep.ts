/**
 * THE ONE STEP AFTER A PUBLISH. Until the change request has merged it is only SAID ("once it merges");
 * after the platform reports the merge (changeRequestState) it is offered as a link. It names only a page
 * this person can open: a route of their own navigation (menuRoutes), never one that would 404 or be
 * forbidden for them.
 *
 * A blueprint: onboard it where onboarding is offered (administrators), else Blueprints, where it is
 * installed and a composition is created from it. Other kinds name no next step.
 */
import { matchPath } from 'react-router'

import type { AppMessageKey } from '../../i18n'

export interface NextStep {
  /** Once the change request merges: said before the merge. */
  message: AppMessageKey
  /** After it merged: said with the link. */
  mergedMessage: AppMessageKey
  action: AppMessageKey
  route: string
}

export const ONBOARD_ROUTE = '/blueprints/onboard'
export const BLUEPRINTS_ROUTE = '/blueprints'

const hasRoute = (routes: readonly { path: string }[], route: string): boolean =>
  routes.some((entry) => matchPath(entry.path, route) !== null)

export const nextStepAfterMerge = (draftKind: string, menuRoutes: readonly { path: string }[]): NextStep | null => {
  if (draftKind !== 'blueprint') { return null }
  if (hasRoute(menuRoutes, ONBOARD_ROUTE)) {
    return { action: 'app.builder.host.next-onboard-action', mergedMessage: 'app.builder.host.next-onboard-merged', message: 'app.builder.host.next-onboard', route: ONBOARD_ROUTE }
  }
  if (hasRoute(menuRoutes, BLUEPRINTS_ROUTE)) {
    return { action: 'app.builder.host.next-create-action', mergedMessage: 'app.builder.host.next-create-merged', message: 'app.builder.host.next-create', route: BLUEPRINTS_ROUTE }
  }
  return null
}
