import { useEffect, useState } from 'react'

import { DRAFT_STORAGE_PREFIX } from '../Form/formDrafts'

const filled = (value: unknown): boolean => value !== undefined && value !== null && value !== ''

/**
 * How many browser drafts a form keeps (Form/formDrafts.ts): the entries of this browser's storage under
 * `K_draft__<owner>` whose name begins with `owner`, so one owner counts its own draft and a family of
 * them (`alert:`) counts each. A draft with nothing filled in is not one. Storage that cannot be read
 * (blocked, private mode) counts 0: the answer is "none to show", never an error.
 */
export const countDrafts = (owner: string): number => {
  if (!owner) { return 0 }
  try {
    const prefix = `${DRAFT_STORAGE_PREFIX}${owner}`
    let count = 0
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key?.startsWith(prefix)) { continue }
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (typeof parsed === 'object' && parsed !== null && Object.entries(parsed).some(([name, value]) => name !== '__owner' && filled(value))) { count += 1 }
      } catch {
        // an entry that is not a draft's JSON is not a draft
      }
    }
    return count
  } catch {
    return 0
  }
}

/** The count, kept current: read on mount, when another tab changes storage, and when this window regains focus. */
export const useDraftCount = (owner: string | undefined): number => {
  const [count, setCount] = useState(() => (owner ? countDrafts(owner) : 0))
  useEffect(() => {
    if (!owner) {
      setCount(0)
      return undefined
    }
    const read = () => { setCount(countDrafts(owner)) }
    read()
    window.addEventListener('storage', read)
    window.addEventListener('focus', read)
    return () => {
      window.removeEventListener('storage', read)
      window.removeEventListener('focus', read)
    }
  }, [owner])
  return count
}
