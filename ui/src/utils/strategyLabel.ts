import { resolveMessage } from '../i18n'
import type { AuthModeType } from '../pages/Login/Login.types'

/**
 * The label a sign-in strategy shows. `graphics.displayNameKey` names a frontend catalog key, resolved
 * through the existing fallback (current locale, then EN, then the literal), with `graphics.displayName`
 * as that literal and `graphics.displayNameParams` as the message's values. A message that needs a value
 * nobody gave falls to the literal too. With no key, today's behaviour: the literal as written. Returns ''
 * when there is neither, so a caller can fall back to its own default instead of showing a key.
 */
export const strategyLabel = (graphics: AuthModeType['graphics']): string => {
  const literal = graphics?.displayName ?? ''
  const key = graphics?.displayNameKey
  if (typeof key !== 'string' || key === '') { return literal }
  return resolveMessage(key, { literal, params: graphics?.displayNameParams, source: 'login strategy' })
}

/**
 * What a strategy is called inside a sentence ("Sign in through … instead"): the `name` its label is made with, when there
 * is one, because the label itself may be a sentence ("Sign in with …"). Otherwise the label.
 */
export const strategyName = (graphics: AuthModeType['graphics']): string => {
  const name = graphics?.displayNameParams?.name
  return typeof name === 'string' && name !== '' ? name : strategyLabel(graphics)
}
