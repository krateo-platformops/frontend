import type { FormWidgetData } from './Form'

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The values a form is seeded with: the schema's defaults under what it is given.
 *
 *   - A CREATE (`deep`): an object the given values carry keeps the schema's OTHER defaults inside it, at every level
 *     (`storage: {size: 20Gi}` under a default `storage: {size: 10Gi, class: fast}` is `{size: 20Gi, class: fast}`). Anything
 *     else the given values hold wins as it is: an empty text, a zero, a `null`, and a LIST, which is replaced whole and never
 *     merged, so a deleted entry or a cleared list never comes back through a default.
 *   - An EDIT (`!deep`): the given values are the resource's own, and an object in them replaces the default object, so the
 *     save never carries a default the resource never had (the changed values are what the write sends, hooks/changedWrite).
 */
export const seedValues = (defaults: Record<string, unknown>, given: Record<string, unknown>, deep: boolean): Record<string, unknown> => {
  if (!deep) { return { ...defaults, ...given } }
  const merged: Record<string, unknown> = { ...defaults }
  for (const [key, value] of Object.entries(given)) {
    const standing = merged[key]
    merged[key] = isPlain(standing) && isPlain(value) ? seedValues(standing, value, true) : value
  }

  return merged
}

type Seeding = Pick<FormWidgetData, 'actions' | 'submitActionId' | 'submitActionSelector' | 'submitPost'> & { resourcesRefs?: { items?: ReadonlyArray<{ id: string; verb?: string }> } }

/**
 * Whether the form edits an object: the action it submits (and the one its selector falls back to, and every one the selector
 * can pick) writes with PATCH or PUT. An allow-listed `submitPost` is a POST: a create.
 */
export const seedsAnUpdate = ({ actions, resourcesRefs, submitActionId, submitActionSelector, submitPost }: Seeding): boolean => {
  if (submitPost) { return false }
  const all = Object.values(actions ?? {}).flat() as { id: string; resourceRefId?: string }[]
  const ids = new Set([submitActionId, submitActionSelector?.default, ...Object.values(submitActionSelector?.map ?? {})])
  return all.some((action) => {
    if (!ids.has(action.id) || !action.resourceRefId) { return false }
    const verb = resourcesRefs?.items?.find(({ id }) => id === action.resourceRefId)?.verb

    return verb === 'PATCH' || verb === 'PUT'
  })
}
