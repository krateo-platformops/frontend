/**
 * Client-side token resolution for widget TEXT — used by Paragraph and by PageHeader.
 *
 * It lived under widgets/Paragraph/ while Paragraph was the only caller. It moved here when the
 * dashboard greeting migrated to PageHeader and shipped reading `Good {localTimeOfDay},
 * {displayName}` LITERALLY on screen: the tokens are resolved by whichever widget renders the
 * string, and the new one did not know to.
 *
 * The chart greeting jq emits literal
 * tokens ({localTimeOfDay}, {displayName}) instead of computing them server-side; the browser
 * resolves them on every render:
 *  - {localTimeOfDay}: snowplow caches a no-apiRef widget's RENDERED output with `now` FROZEN at
 *    resolve time, so a server-side time-of-day is cache-incoherent (an 11:50-Rome user saw a
 *    stale "Good evening"). Resolving in the browser makes the bucket correct for the viewer's
 *    clock AND TZ on every render, immune to snowplow's render cache. See snowplow-cache-coherence.
 *  - {greeting}: the same bucket as {localTimeOfDay}, but the WHOLE phrase from the catalog
 *    (app.common.greeting.*), so a language that greets differently ("Buonasera") is translated, not patched.
 *  - {displayName}: the greeting is the ONLY server-side consumer of the login displayName. Under
 *    the identity-injection migration the frontend stops volunteering identity in `?extras=` (see
 *    hooks/useWidgetQuery buildExtrasParam + the api.SNOWPLOW_IDENTITY_INJECTION capability flag),
 *    so the greeting renders the name from the browser's own login state (localStorage `K_user`).
 *    A user with no display name is greeted by their username; with neither, the clause is dropped
 *    ("Buonasera", not "Buonasera, there": no fallback word exists in every language). See snowplow docs/definitive-cache-identity-architecture-2026-07-07.md §1.2/§4.2.
 *  - {portalAddress}: the address the portal is open at (`https://portal.example.com`), which no server-side computation knows,
 *    so a chart can show or copy the FULL address of one of its pages. The `copy` action fills it too.
 */

import { t } from '../i18n'

import { getUserInfo } from './getUserInfo'

export const LOCAL_TIME_OF_DAY_TOKEN = '{localTimeOfDay}'
export const DISPLAY_NAME_TOKEN = '{displayName}'
/** The whole greeting for the viewer's time of day, in the language of the portal ("Good evening", "Buonasera"). */
export const GREETING_TOKEN = '{greeting}'

/** The scheme and host the portal is open at, with no trailing slash. */
export const PORTAL_ADDRESS_TOKEN = '{portalAddress}'
export const withPortalAddress = (text: string): string => (
  text.includes(PORTAL_ADDRESS_TOKEN) ? text.split(PORTAL_ADDRESS_TOKEN).join(window.location.origin) : text
)

/** Browser-local time-of-day bucket from the viewer's clock (injectable for tests). */
export const localTimeOfDay = (now: Date = new Date()): string => {
  const hour = now.getHours()
  if (hour < 12) { return 'morning' }
  if (hour < 18) { return 'afternoon' }
  return 'evening'
}

/**
 * The greeting phrase for the viewer's time of day, from the catalog: "Good morning" / "Buongiorno". A
 * whole phrase because languages do not greet by putting a time-of-day word into an English sentence
 * ({localTimeOfDay} stays for charts that wrote it: its word is English whatever the language). The
 * hours are {localTimeOfDay}'s.
 */
export const localGreeting = (now: Date = new Date()): string => {
  const bucket = localTimeOfDay(now)
  if (bucket === 'morning') { return t('app.common.greeting.morning') }
  return bucket === 'afternoon' ? t('app.common.greeting.afternoon') : t('app.common.greeting.evening')
}

/** What the viewer is called: the display name, else the signed-in username, else nothing. PURE: the
 * localStorage read lives in resolveLocalTokens, so this stays trivially testable and never touches the DOM. */
export const viewerDisplayName = ({ displayName, username }: { displayName?: string; username?: string } = {}): string | undefined => {
  for (const name of [displayName, username]) {
    if (typeof name === 'string' && name.trim() !== '') { return name.trim() }
  }
  return undefined
}

/** The token with the separator and spaces before it (", {displayName}", " {displayName}", "— {displayName}"), or,
 * when it opens the text, with the separator and spaces after it. With no name there is no word to put there, and any word would
 * be in one language ("there" read "Benvenuto, there"), so the clause is dropped and the sentence
 * ends where the name would have begun. */
const NAMELESS = /^\{displayName\}\s*[,;:\u2013\u2014-]?\s*|\s*[,;:\u2013\u2014-]?\s*\{displayName\}/g

/** Replace client-side tokens ({greeting}, {localTimeOfDay}, {displayName}) in a widget text string. A
 * non-string input is returned unchanged; a token-free string reads neither clock nor localStorage
 * (the login-state read fires only when {displayName} is actually present). */
export const resolveLocalTokens = (text: string | undefined): string | undefined => {
  if (typeof text !== 'string') {
    return text
  }
  let out = withPortalAddress(text)
  if (out.includes(LOCAL_TIME_OF_DAY_TOKEN)) {
    out = out.split(LOCAL_TIME_OF_DAY_TOKEN).join(localTimeOfDay())
  }
  if (out.includes(GREETING_TOKEN)) {
    out = out.split(GREETING_TOKEN).join(localGreeting())
  }
  if (out.includes(DISPLAY_NAME_TOKEN)) {
    const name = viewerDisplayName(getUserInfo())
    out = name === undefined ? out.replace(NAMELESS, '').trim() : out.split(DISPLAY_NAME_TOKEN).join(name)
  }
  return out
}
