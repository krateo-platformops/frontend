import { useEffect } from 'react'

import { useAddressParams } from '../../hooks/useAddressParams'

/** What this session has already settled, by parameter name: one JSON array in sessionStorage. */
const SETTLED_KEY = 'krateo.queryDefaults.settled.v1'

const settledNames = (): string[] => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SETTLED_KEY) ?? '[]') as unknown
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === 'string') : []
  } catch {
    return []
  }
}

const settle = (names: string[]): void => {
  try {
    sessionStorage.setItem(SETTLED_KEY, JSON.stringify([...new Set([...settledNames(), ...names])]))
  } catch {
    // Storage blocked: the defaults then apply on each landing, which is the safe side of "never lose the person's address".
  }
}

/**
 * `queryDefaults` of a Flex: the address parameters a page is opened with when the person has none.
 *
 * Applied ONCE per browser session per parameter, on the first landing: a person who then clears
 * the Namespace switcher to "all" has made a choice that a remount (another page and back) must not
 * undo, so a parameter is settled the first time it is looked at, whether or not it was filled in.
 * A parameter the address already carries is never replaced, and the address is replaced, not
 * pushed, so Back does not step through the default.
 *
 * Draws nothing.
 */
export const QueryDefaults = ({ defaults }: { defaults: ReadonlyArray<{ name: string; value: string }> }): null => {
  const writeParams = useAddressParams()

  useEffect(() => {
    const settled = new Set(settledNames())
    const fresh = defaults.filter(({ name }) => !settled.has(name))
    if (!fresh.length) { return }
    settle(fresh.map(({ name }) => name))
    writeParams((previous) => {
      const next = new URLSearchParams(previous)
      let changed = false
      for (const { name, value } of fresh) {
        if (value && !next.has(name)) {
          next.set(name, value)
          changed = true
        }
      }
      return changed ? next : previous
    }, { replace: true })
    // Once, on landing: a later change of `defaults` is not a new landing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
