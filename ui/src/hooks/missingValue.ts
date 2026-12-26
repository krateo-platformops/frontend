import { toPath } from 'lodash'

import { t } from '../i18n'

/** Thrown before anything is confirmed or sent: the object a write names has no value. `message` is what the person reads. */
export class MissingValueError extends Error {
  constructor() {
    super(t('app.common.actions.service.unbuildable'))
    this.name = 'MissingValueError'
  }
}

/** What a `${…}` gives when there was nothing to give: jq's `null`, or the text a `null` or an absent value turns into. */
const EMPTY_HANDED = new Set<unknown>([null, undefined, 'null', 'undefined'])

/**
 * A safety net under every write: an override that computes the object's name or namespace and comes back empty-handed would
 * leave the address on the ref's placeholder, without a namespace, or on an object called "undefined". An empty TEXT stays
 * what it was (a create with no name of its own).
 */
export const assertTargetGiven = (path: string, value: unknown): void => {
  const [root, key, ...rest] = toPath(path)
  if (root === 'metadata' && (key === 'name' || key === 'namespace') && rest.length === 0 && EMPTY_HANDED.has(value)) {
    throw new MissingValueError()
  }
}
