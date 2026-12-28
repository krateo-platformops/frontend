/**
 * What of a sign-in answer the portal keeps. An ALLOW LIST: a field authn adds later is not stored until it is named here.
 * No import of the app here, so the clean-up at the end can run before anything else does.
 */
const SESSION_FIELDS = ['accessToken', 'groups', 'previousLogin'] as const
/** The nested objects, and the fields of each that the portal reads. */
const NESTED_FIELDS = { strategy: ['kind', 'name'], user: ['avatarURL', 'displayName', 'email', 'username'] } as const

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const pick = (from: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(fields.filter((field) => Object.hasOwn(from, field)).map((field) => [field, from[field]]))

/** The answer with the listed fields only. */
export const storedSignInOf = (answer: unknown): unknown => {
  if (!isObject(answer)) { return answer }
  const kept = pick(answer, SESSION_FIELDS)
  Object.entries(NESTED_FIELDS).forEach(([name, fields]) => {
    const value = answer[name]
    if (isObject(value)) {
      kept[name] = pick(value, fields)
    } else if (value === null) {
      kept[name] = null
    }
  })
  return kept
}

/**
 * A sign-in an earlier version stored may hold more: it is written again with the listed fields only. The same person stays
 * signed in (other tabs see the same account and do nothing). One that cannot be read is left as it is.
 */
export const trimStoredSignIn = (): void => {
  try {
    const raw = localStorage.getItem('K_user')
    if (!raw) { return }
    const stored: unknown = JSON.parse(raw)
    if (!isObject(stored)) { return }
    const kept = JSON.stringify(storedSignInOf(stored))
    // Compared by size: the same fields in another order are no reason to write.
    if (kept.length !== JSON.stringify(stored).length) { localStorage.setItem('K_user', kept) }
  } catch { /* unreadable, or no storage: as before */ }
}
