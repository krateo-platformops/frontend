import { resolveMessage } from '../i18n'
import type { AuthModeType } from '../pages/Login/Login.types'

/**
 * The label a sign-in strategy shows. `graphics.displayNameKey` names a frontend catalog key, resolved
 * through the existing fallback (current locale, then EN, then the literal), with `graphics.displayName`
 * as that literal. With no key, today's behaviour: the literal as written. Returns '' when there is
 * neither, so a caller can fall back to its own default instead of showing a key.
 */
export const strategyLabel = (graphics: AuthModeType['graphics']): string => {
  const literal = graphics?.displayName ?? ''
  const key = graphics?.displayNameKey
  if (typeof key !== 'string' || key === '') { return literal }
  return resolveMessage(key, { literal, source: 'login strategy' })
}
