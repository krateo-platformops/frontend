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

/** A namespace is a DNS label. */
const NAMESPACE = /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/

/**
 * What no object is called, whatever its kind: a name that starts or ends with `-`, `.` or `_` (a name built around a part
 * that came out empty, `orders-`), or holds a space, a `/` or a `%`, or is longer than 253 characters. Everything else is left to
 * the API server, which knows the rule of each kind (an RBAC name may hold `:` and capitals).
 */
const isName = (name: string): boolean => name.length <= 253 && !/^[-._]|[-._]$|[\s/%]/.test(name)

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * A safety net under every write: an override that computes the object's name or namespace and comes back empty-handed or
 * with something no object can be called is not sent. Checked on the finished body, for what the computed overrides
 * wrote. An empty name is sent only beside a `generateName`: the API server then chooses the name.
 */
export const assertTargetsNamed = (computed: ReadonlyArray<string>, payload: { metadata?: unknown }): void => {
  const metadata = (payload.metadata ?? {}) as Record<string, unknown>
  for (const path of computed) {
    const [root, only, ...rest] = toPath(path)
    if (root !== 'metadata' || rest.length > 0) { continue }
    for (const key of only ? [only] : ['name', 'namespace']) {
      if ((key !== 'name' && key !== 'namespace') || (!only && !(key in metadata))) { continue }
      const value = metadata[key]
      const chosenByServer = key === 'name' && value === '' && textOf(metadata.generateName) !== ''
      const valid = key === 'name' ? isName(textOf(value)) : NAMESPACE.test(textOf(value))
      if (EMPTY_HANDED.has(value) || (!chosenByServer && (textOf(value) === '' || !valid))) {
        throw new MissingValueError()
      }
    }
  }
}
