import type { PickState } from '../../utils/sourcePick'

import { checkboxLink } from './fieldConfig'
import type { ResultSpec } from './FormResult'

type Raw = Record<string, unknown>

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * A checkbox's `withoutLinkResult`: the Result that stands in place of the form when that checkbox, as it is finally drawn, has no link. Used where a tick
 * only means something with the notice it refers to, so a form with nothing to link to is not offered at all.
 *
 * It is decided at run time, after the `publicSource` was read, and with the very function that decides what link is drawn (`checkboxLink`), so the
 * Result and the link can never disagree. Nothing is decided while the source is still loading, and a source that gave nothing (the pick is
 * `unavailable`) keeps what it has always done: the reason and Try again stand in the place of the text that was not given.
 */
export const resultWithoutLink = (checkboxes: unknown, picks: Readonly<Record<string, PickState>>, sourceRead: boolean): ResultSpec | undefined => {
  if (!sourceRead || !Array.isArray(checkboxes)) { return undefined }
  for (const entry of checkboxes) {
    if (!isRecord(entry) || !isRecord(entry.withoutLinkResult)) { continue }
    const picked = typeof entry.fromPick === 'string' ? picks[entry.fromPick] : undefined
    if (picked?.state === 'unavailable') { continue }
    if (!checkboxLink(entry, picked)) { return entry.withoutLinkResult as unknown as ResultSpec }
  }
  return undefined
}
