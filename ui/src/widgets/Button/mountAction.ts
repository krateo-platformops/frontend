import type { ResourcesRefs } from '../../types/Widget'

/** The slice of a rest action the mount rule reads. */
interface ActionLike {
  confirmAgentOnly?: boolean
  requireConfirmation?: boolean
  resourceRefId?: string
}

/**
 * May an action run by itself, when its widget mounts, with nobody having pressed anything?
 *
 * Only when it would not ask. An action that opens a dialog on page load would be a prompt nobody expected,
 * and a write that skipped its confirmation would be a write nobody agreed to. So:
 *
 * - a READ (GET) runs, unless the action asks for confirmation (`requireConfirmation`);
 * - a WRITE runs only when it carries `confirmAgentOnly`, the one existing opt-out for a write to the
 *   person's OWN preferences (recording their last visit, say), which needs no confirmation when the person
 *   is the actor. Every other write never runs on mount: no one confirmed it.
 *
 * The ref is looked up in the widget's own `resourcesRefs`; an action whose ref is missing does not run (the
 * click path reports that to the person; there is nobody to tell here).
 */
export const mayRunOnMount = (action: ActionLike, resourcesRefs: ResourcesRefs): boolean => {
  const ref = resourcesRefs?.items?.find(({ id }) => id === action.resourceRefId)
  if (!ref) { return false }
  if (ref.verb === 'GET') { return !action.requireConfirmation }
  return action.confirmAgentOnly === true
}
