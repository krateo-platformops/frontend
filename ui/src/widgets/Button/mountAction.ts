import type { ResourcesRefs } from '../../types/Widget'

/** The slice of a rest action the mount rule reads. */
interface ActionLike {
  requireConfirmation?: boolean
  resourceRefId?: string
  /** `rest` (a call) or `copy` (the clipboard): only a rest read can run on mount. */
  type?: string
}

/**
 * May an action run by itself, when its widget mounts, with nobody having pressed anything?
 *
 * ONLY A READ. A page is reached by a link, so anything that runs on mount runs because someone followed a
 * link, not because the person chose to act: a write there would let a link change the cluster (the
 * cross-site request pattern), and no confirmation dialog can be shown for it. So a write never runs on mount,
 * whatever its flags, `confirmAgentOnly` included. A read (GET) runs unless it asks for a confirmation
 * (`requireConfirmation`), because a dialog nobody expected is no better.
 *
 * The ref is looked up in the widget's own `resourcesRefs`; an action whose ref is missing does not run (the
 * click path reports that to the person; there is nobody to tell here).
 */
export const mayRunOnMount = (action: ActionLike, resourcesRefs: ResourcesRefs): boolean => {
  // A copy needs a person's gesture (the browser refuses the clipboard otherwise) and calls nothing.
  if (action.type === 'copy') { return false }
  // A dismiss closes what the person has open: it never runs on its own.
  if (action.type === 'dismiss') { return false }
  // A refresh on mount would read the page again each time it is drawn: it waits for a press.
  if (action.type === 'refresh') { return false }
  // A change to a service never runs on mount, whatever it says: nobody pressed anything, and it carries the person's token.
  if (action.type === 'service') { return false }
  const ref = resourcesRefs?.items?.find(({ id }) => id === action.resourceRefId)
  return ref?.verb === 'GET' && !action.requireConfirmation
}
