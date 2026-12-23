/**
 * The point of these is the FALL-THROUGH, not the table lookups.
 *
 * Any classifier passes its own enumerated cases — that proves the Set literals were typed
 * correctly and nothing else. What has to hold is the behaviour on inputs this file has never seen:
 * a cause newer than this code, a body that is not authn's shape at all, and the 300 quirk. Those
 * are the cases a release of authn will actually produce, and the ones a reader needs to trust.
 *
 * Since authn 0.35.0 there is a second axis: the SAME status and the SAME unknown cause must read
 * differently on a password form and on an oidc/oauth round trip, because only one of them had
 * anything typed into it. That pair is the most important assertion in this file.
 */
import { describe, expect, it } from 'vitest'

import {
  CALLBACK_NO_STRATEGY,
  CALLBACK_STATE_MISMATCH,
  callbackFailureOf,
  failureTitleOf,
  LOGIN_FAILURE_TITLE,
  LOGIN_NO_ANSWER,
  loginFailureCauseOf,
  STRATEGY_WITHOUT_PATH,
  strategiesFailureOf,
} from './loginFailureCause'

const body = (reason: string) => ({ details: { causes: [{ message: 'human text', reason }] } })

describe('loginFailureCauseOf', () => {
  it('a refused caller is told to retype, and is not told to call anyone', () => {
    const cause = loginFailureCauseOf(403, body('InvalidCredentials'), 'password')
    expect(cause.action).toBe('retype')
    expect(cause.reason).toBe('InvalidCredentials')
    expect(cause.text).not.toMatch(/administrator/i)
  })

  it("authn's own failure is escalated, and is NOT presented as a credential problem", () => {
    const own = [
      'LDAPUnavailable', 'IssuanceFailed', 'UserLookupFailed', 'PasswordLookupFailed',
      // 0.35.0's additions, all 500, all authn or its IdP failing rather than the caller.
      'TokenExchangeFailed', 'OIDCDiscoveryFailed',
      'ClientSecretLookupFailed', 'UserInfoFailed', 'RESTActionFailed',
      'OIDCConfigLookupFailed', 'OAuthConfigLookupFailed',
    ]
    for (const reason of own) {
      const cause = loginFailureCauseOf(500, body(reason), 'redirect')
      expect(cause.action, reason).toBe('escalate')
      // The whole defect was telling someone to check a password that was correct. If this text
      // ever says "check them and try again" for a server fault, the fix has been undone.
      expect(cause.text, reason).not.toMatch(/check them/i)
      expect(cause.text, reason).toMatch(/not a problem with what you typed/i)
      // A failure to reach or read something is the case a retry CAN fix, so this copy keeps it.
      expect(cause.text, reason).toMatch(/retry shortly/i)
    }
  })

  it('a config the page offered but authn does not have escalates despite its 404', () => {
    // The method list comes from authn's own /strategies, so offering a method that is not there is
    // our bug or a broken install — never something to retype. LDAPConfigNotFound established the
    // rule; 0.35.0 added the other two and they must follow it.
    for (const reason of ['LDAPConfigNotFound', 'OIDCConfigNotFound', 'OAuthConfigNotFound']) {
      const cause = loginFailureCauseOf(404, body(reason), 'redirect')
      expect(cause.action, reason).toBe('escalate')
      // A config that is not there does not appear by waiting: no "retry shortly".
      expect(cause.text, reason).not.toMatch(/retry shortly/i)
      expect(cause.text, reason).toMatch(/retrying will not help/i)
    }
  })

  it('a malformed request from the portal escalates: it is our bug, and 400 must not read as "retype"', () => {
    // These are 4xx, which is exactly where the old status-only reading sent people to retype. A
    // person cannot fix a missing ?name= or a missing X-Auth-Code by typing anything.
    for (const reason of ['MissingConfigName', 'MissingAuthorizationCode', 'InvalidRequestBody']) {
      const cause = loginFailureCauseOf(400, body(reason), 'redirect')
      expect(cause.action, reason).toBe('escalate')
      expect(cause.text, reason).not.toMatch(/check them/i)
      // Our bug or the install's, identical on every attempt. These used to share PLATFORM's
      // "retry shortly" — the same class of wrong advice as the GroupNotAllowed defect.
      expect(cause.text, reason).not.toMatch(/retry shortly/i)
      expect(cause.text, reason).toMatch(/retrying will not help/i)
      expect(cause.text, reason).toMatch(/not a problem with what you typed/i)
      expect(cause.text, reason).toMatch(/administrator/i)
    }
    // And the same holds on the password form, where the 400 is equally not the person's text.
    expect(loginFailureCauseOf(400, body('InvalidRequestBody'), 'password').action).toBe('escalate')
  })

  // THE 0.35.0 CASE THAT NEEDED A THIRD ACTION.

  it('a rejected authorization code says start over, names no credentials, and does not promise one retry will fix it', () => {
    const cause = loginFailureCauseOf(403, body('AuthorizationCodeRejected'), 'redirect')
    expect(cause.action).toBe('restart')
    // Nothing was typed, so this must never ask for a retype — it is a 403, which is precisely
    // where the password form's reading sends people to check their credentials.
    expect(cause.text).not.toMatch(/check them/i)
    expect(cause.text).not.toMatch(/credentials were not accepted/i)
    expect(cause.text).toMatch(/start the sign-in again/i)
    // authn confirmed the cause also covers redirect_uri mismatch and a bad PKCE verifier, which no
    // number of retries fixes, and it cannot tell those apart from an expiry. So the copy has to
    // hand off on the second failure rather than send someone round a loop that cannot terminate.
    expect(cause.text).toMatch(/second time/i)
    expect(cause.text).toMatch(/administrator/i)
  })

  it('a missing PKCE verifier says start over HERE, and does not claim the code was refused', () => {
    // MissingCodeVerifier is a 400 authn sends before it calls the IdP: this browser had no
    // verifier to send (callback reloaded, another browser, storage cleared). Nothing was refused,
    // so RESTART's "the code from your identity provider was refused" would be a false statement.
    const cause = loginFailureCauseOf(400, body('MissingCodeVerifier'), 'redirect')
    expect(cause.action).toBe('restart')
    expect(cause.reason).toBe('MissingCodeVerifier')
    expect(cause.text).toMatch(/could not be finished in this browser/i)
    expect(cause.text).toMatch(/start the sign-in again/i)
    expect(cause.text).not.toMatch(/refused/i)
    // It is a 400, which the password reading would send to "check them".
    expect(cause.text).not.toMatch(/check them/i)
    // A plain-http portal or a cross-origin redirectURI loses the verifier on every attempt, so the
    // copy has to hand off rather than loop.
    expect(cause.text).toMatch(/keeps happening/i)
    expect(cause.text).toMatch(/administrator/i)
  })

  // THE CASE THAT NEEDED A FOURTH ACTION.

  it('a person the control plane will not admit is told to ask for access — not to retry, not that the credentials failed', () => {
    // GroupNotAllowed: the IdP signed them in, the code and the ID token were accepted, and the
    // OIDCConfig's allowedGroups then refused them. It used to fall through to escalate, and the
    // page said "the platform could not check your credentials … retry shortly" — false on every
    // count. This is the reported defect; each assertion below is one of its wrong claims.
    const cause = loginFailureCauseOf(403, body('GroupNotAllowed'), 'redirect')
    expect(cause.action).toBe('request-access')
    expect(cause.reason).toBe('GroupNotAllowed')
    expect(cause.text).toMatch(/not allowed into this control plane/i)
    expect(cause.text).toMatch(/ask its owner/i)
    // The credentials WERE checked, and they were fine.
    expect(cause.text).not.toMatch(/could not check/i)
    expect(cause.text).not.toMatch(/credentials were not accepted/i)
    expect(cause.text).not.toMatch(/check them/i)
    // No retry admits someone who is not in the group.
    expect(cause.text).not.toMatch(/retry|try again|start the sign-in again/i)
  })

  it('GroupNotAllowed is read by its cause, so the flow does not change the answer', () => {
    // authn sends it only from /oidc/login and /oidc/stepup — OAuthConfig has no allowedGroups, and
    // the password routes never send it. The classification follows the cause anyway, so a route
    // that gains the field later is already covered and cannot fall back into "retype".
    expect(loginFailureCauseOf(403, body('GroupNotAllowed'), 'password').action).toBe('request-access')
  })

  it('UserDisabled says the account is switched off and offers no retry, on both flows', () => {
    for (const flow of ['password', 'redirect'] as const) {
      const cause = loginFailureCauseOf(403, body('UserDisabled'), flow)
      expect(cause.action).toBe('escalate')
      expect(cause.reason).toBe('UserDisabled')
      expect(cause.text).toMatch(/account is disabled/i)
      expect(cause.text).toMatch(/administrator/i)
      expect(cause.text).not.toMatch(/check them|credentials were not accepted|retry shortly/i)
    }
  })

  it('AccountBlocked (403) says the account is blocked and offers no retry, on both flows', () => {
    for (const flow of ['password', 'redirect'] as const) {
      const cause = loginFailureCauseOf(403, body('AccountBlocked'), flow)
      expect(cause).toEqual({ action: 'escalate', reason: 'AccountBlocked', text: 'This account is blocked. Please contact your administrator.' })
      expect(cause.text).not.toMatch(/check them|try again|retry/i)
    }
  })

  it('a 403 with another cause is read as before: unknown on the password form is retype, on a redirect a fault of the platform', () => {
    expect(loginFailureCauseOf(403, body('SomeCauseNewerThanThis'), 'password').action).toBe('retype')
    expect(loginFailureCauseOf(403, body('SomeCauseNewerThanThis'), 'redirect').action).toBe('escalate')
    expect(loginFailureCauseOf(403, body('SomeCauseNewerThanThis'), 'redirect').text).not.toMatch(/blocked/i)
    // The cause belongs to its status: a 401 AccountBlocked is not this refusal, and a 403 SessionEnded is not that one.
    expect(loginFailureCauseOf(401, body('AccountBlocked'), 'password').text).not.toMatch(/blocked/i)
    expect(loginFailureCauseOf(403, body('SessionEnded'), 'password').action).not.toBe('restart')
  })

  it('SessionEnded (401), also in the middle of signing in, says to sign in again: a restart the person starts, never a retry by itself', () => {
    for (const flow of ['password', 'redirect'] as const) {
      const cause = loginFailureCauseOf(401, body('SessionEnded'), flow)
      expect(cause).toEqual({ action: 'restart', reason: 'SessionEnded', text: 'Your sign-in was ended. Please sign in again.' })
    }
  })

  it('SessionEnded at a SIGN-IN right after a sign-out: its own title, the wait authn names, never a number of ours', () => {
    const waiting = loginFailureCauseOf(401, body('SessionEnded'), 'password', { retryAfter: 3 })
    expect(waiting).toEqual({ action: 'restart', reason: 'SessionEnded', text: 'Try again in 3 seconds.', title: 'You’ve just been signed out' })
    expect(loginFailureCauseOf(401, body('SessionEnded'), 'redirect', { retryAfter: 1 }).text).toBe('Try again in 1 second.')
    // No Retry-After: the plain sentence, not a made-up wait.
    expect(loginFailureCauseOf(401, body('SessionEnded'), 'redirect', {}).text).toBe('Please sign in again.')
    expect(failureTitleOf(waiting)).toBe('You’ve just been signed out')
    expect(failureTitleOf({ action: 'restart' })).toBe(LOGIN_FAILURE_TITLE.restart)
  })

  // authn's NAME GUARD (0.41.0, 0.42.0): "Refusals every login shares", all "Tell an administrator".

  /*
   * Every one of these is a 403 that comes AFTER the identity is proven. Unmapped, the password form
   * read them as "check them and try again" — about a password that was right — and the redirect
   * flow as "a fault on the platform's side". authn sends all three from basic, ldap, oauth and oidc
   * (PlatformGroupNotAllowed from the identity sources only, of which ldap is the password one), so
   * each is asserted on both flows.
   */
  describe.each([
    'UsernameUnavailable',
    'SystemGroupNotAllowed',
    'PlatformGroupNotAllowed',
  ])('%s — an account authn will not admit as it is set up', (reason) => {
    it.each(['password', 'redirect'] as const)('on the %s flow: escalate, say the sign-in worked, send them to an administrator', (flow) => {
      const cause = loginFailureCauseOf(403, body(reason), flow)
      expect(cause.action).toBe('escalate')
      expect(LOGIN_FAILURE_TITLE[cause.action]).toBe('Sign-in unavailable')
      // The cause rides along, for the administrator: the copy deliberately does not say which rule
      // fired, and authn's warn line is keyed by it.
      expect(cause.reason).toBe(reason)
      // What is true: the identity WAS proven, and it is this account that cannot be admitted.
      expect(cause.text).toMatch(/your sign-in worked/i)
      expect(cause.text).toMatch(/this account cannot be admitted as it is set up/i)
      expect(cause.text).toMatch(/tell an administrator/i)
      // Not a credential problem: the defect on the password form was exactly this.
      expect(cause.text).not.toMatch(/check them|credentials were not accepted/i)
      expect(cause.text).toMatch(/not a problem with what you typed/i)
      // The guard answers the same on every attempt.
      expect(cause.text).not.toMatch(/retry shortly|try again|start the sign-in again/i)
      expect(cause.text).toMatch(/retrying will not help/i)
      // Not GroupNotAllowed's "ask for access" — no grant fixes a name or a group the identity brings
      // — and not an outage: everyone else signs in fine.
      expect(cause.text).not.toMatch(/ask its owner|give you access/i)
      expect(cause.text).not.toMatch(/fault on the platform|could not check/i)
    })
  })

  it('the name guard did not move GroupNotAllowed: that one is still "ask for access"', () => {
    // Both are a proven identity refused admission; only GroupNotAllowed has a grant to ask for.
    const guard = loginFailureCauseOf(403, body('UsernameUnavailable'), 'redirect')
    const groups = loginFailureCauseOf(403, body('GroupNotAllowed'), 'redirect')
    expect(groups.action).toBe('request-access')
    expect(groups.text).not.toBe(guard.text)
  })

  it('a refused IdP response escalates WITHOUT promising a retry, because retrying is futile', () => {
    // authn's own comment on these three: "retrying unchanged fails again". An OIDCConfig pointing
    // at the wrong issuer refuses identically forever, so the ordinary platform copy — which says
    // "retry shortly" — would send someone round a loop with no exit. (TokenExpired used to be the
    // fourth; authn says "Start the sign-in again" for it — see the next test.)
    for (const reason of ['IDTokenInvalid', 'IssuerMismatch', 'AudienceMismatch']) {
      const cause = loginFailureCauseOf(403, body(reason), 'redirect')
      expect(cause.action, reason).toBe('escalate')
      expect(cause.text, reason).toMatch(/retrying will not help/i)
      expect(cause.text, reason).not.toMatch(/retry shortly/i)
      // Still not the person's fault, and still nothing to retype.
      expect(cause.text, reason).not.toMatch(/check them/i)
    }
  })

  it('TokenExpired is a restart, as authn says — and a repeat is named as a clock problem for an administrator', () => {
    // authn's docs/api.md: "Start the sign-in again. Repeating means the clocks of authn and the IdP
    // disagree." It used to escalate with "Retrying will not help", which contradicts that: an ID
    // token that was merely slow to arrive is replaced by a fresh one.
    const cause = loginFailureCauseOf(403, body('TokenExpired'), 'redirect')
    expect(cause.action).toBe('restart')
    expect(cause.reason).toBe('TokenExpired')
    expect(cause.text).toMatch(/start the sign-in again/i)
    expect(cause.text).toMatch(/if it keeps happening, tell an administrator/i)
    expect(cause.text).toMatch(/clocks/i)
    expect(cause.text).not.toMatch(/retrying will not help/i)
  })

  it('TokenExpired here is the ID token, NOT the session token authFailureCause knows', () => {
    // Same string, different subject: authFailureCause.ts treats TokenExpired as "your session
    // ended, sign in again" on a resource 401. On the LOGIN route it is the ID token the IdP just
    // issued, and its repeat is a clock problem — something a session expiry never is. If someone
    // ever unifies the two sets, this is the test that should stop them.
    const cause = loginFailureCauseOf(403, body('TokenExpired'), 'redirect')
    expect(cause.text).not.toMatch(/session/i)
    expect(cause.text).toMatch(/identity provider/i)
  })

  it('a 500 authn marks "Tell an administrator" does NOT say "retry shortly" — the guidance wins over the code', () => {
    // docs/api.md gives these seven "Tell an administrator", not "Retry later": a configuration
    // problem that fails identically until someone fixes it. Read by status alone they are 500s,
    // and every 500 used to say "retry shortly". IssuerUnknown, IssuerConflict and LDAPConfigInvalid
    // were also missed once before, when this file was built from release notes.
    const configuration = [
      'IssuerUnknown', 'IssuerConflict', 'OIDCConfigInvalid', 'LDAPConfigInvalid',
      'PasswordSecretMissing', 'LDAPBindFailed', 'LDAPSearchFailed',
      // authn#143: the RESTAction answered, but not with a usable identity.
      'RESTActionIdentityInvalid',
    ]
    for (const reason of configuration) {
      for (const flow of ['password', 'redirect'] as const) {
        const cause = loginFailureCauseOf(500, body(reason), flow)
        expect(cause.action, reason).toBe('escalate')
        expect(cause.text, reason).not.toMatch(/retry shortly/i)
        expect(cause.text, reason).toMatch(/retrying will not help/i)
        expect(cause.text, reason).toMatch(/not a problem with what you typed/i)
        expect(cause.text, reason).toMatch(/administrator/i)
      }
    }
  })

  // THE CASES THAT MATTER. Each is something a future authn release or a proxy really produces.

  it('an UNKNOWN cause falls through to the status code, and reads the 4xx FOR THE FLOW', () => {
    // authn's contract is that causes are only added. So a cause this file has never heard of is
    // newer than this file, not broken — and the code still carries the user-facing split.
    expect(loginFailureCauseOf(500, body('SomeCause20280101'), 'password').action).toBe('escalate')
    expect(loginFailureCauseOf(500, body('SomeCause20280101'), 'redirect').action).toBe('escalate')

    // THIS PAIR IS THE POINT. Same status, same unknown cause, opposite answers — because only the
    // password form had anything typed into it. Reading the redirect 4xx as "retype" would print
    // "check them and try again" on a page with no field to check.
    expect(loginFailureCauseOf(403, body('SomeCause20280101'), 'password').action).toBe('retype')
    expect(loginFailureCauseOf(403, body('SomeCause20280101'), 'redirect').action).toBe('escalate')
    expect(loginFailureCauseOf(403, body('SomeCause20280101'), 'redirect').text).not.toMatch(/check them/i)

    // And the redirect 4xx promises no retry. A refusal is an answer, not an outage — this is exactly
    // what GroupNotAllowed said while it was unknown here. The raw cause stays, for the administrator.
    const refused = loginFailureCauseOf(403, body('SomeCause20280101'), 'redirect')
    expect(refused.text).not.toMatch(/retry shortly/i)
    expect(refused.text).toMatch(/retrying will not help/i)
    expect(refused.text).toMatch(/administrator/i)
    expect(refused.reason).toBe('SomeCause20280101')
    // An unknown 5xx keeps PLATFORM: a server failure is where waiting can help.
    expect(loginFailureCauseOf(500, body('SomeCause20280101'), 'redirect').text).toMatch(/retry shortly/i)

    // The unrecognised reason is still reported, so it reaches logs rather than vanishing.
    expect(loginFailureCauseOf(500, body('SomeCause20280101'), 'password').reason).toBe('SomeCause20280101')
  })

  it('a body that is not authn\'s shape still classifies, and reports no reason', () => {
    // A proxy returning HTML, an empty body, a parse that yielded a string. None of these may throw:
    // the sign-in page has nothing else to show if the classifier dies.
    for (const junk of [null, undefined, '<html>502 Bad Gateway</html>', 42, {}, { details: {} }, { details: { causes: [] } }]) {
      const label = JSON.stringify(junk)
      expect(loginFailureCauseOf(502, junk, 'password').action, label).toBe('escalate')
      expect(loginFailureCauseOf(502, junk, 'password').reason, label).toBeNull()
      expect(loginFailureCauseOf(403, junk, 'password').action, label).toBe('retype')
      // A proxy answering 403 with HTML on the oidc callback must not become "check your password".
      expect(loginFailureCauseOf(403, junk, 'redirect').action, label).toBe('escalate')
    }
  })

  it('a cause with a non-string reason is treated as absent rather than trusted', () => {
    expect(loginFailureCauseOf(500, { details: { causes: [{ reason: 42 }] } }, 'password').reason).toBeNull()
    expect(loginFailureCauseOf(500, { details: { causes: [{ reason: '' }] } }, 'password').reason).toBeNull()
  })

  it('AmbiguousUser is classified by its cause, not by its 3xx code', () => {
    // It arrives as 300. Before 0.35.0 its body also said "status":"Success" — an authn quirk since
    // fixed, though nothing here ever read `status`. Read by code alone it would land in the retype
    // arm and tell someone to check a password that is fine. It needs its own message: neither
    // "retype" nor "there is an outage".
    const cause = loginFailureCauseOf(300, body('AmbiguousUser'), 'password')
    expect(cause.action).toBe('escalate')
    expect(cause.text).toMatch(/more than one directory entry/i)
    expect(cause.text).not.toMatch(/retry shortly/i)
  })

  it('never surfaces authn\'s own message text', () => {
    // authn's messages are for humans and may change; branching or displaying them couples us to
    // wording they explicitly reserve the right to alter. authn also keeps the IdP's own
    // error_description out of the response on purpose, because it names internal endpoints.
    const cause = loginFailureCauseOf(403, { details: { causes: [{ message: 'LEAKED', reason: 'InvalidCredentials' }] }, message: 'ALSO LEAKED' }, 'password')
    expect(cause.text).not.toMatch(/LEAKED/)
  })
})

describe('callbackFailureOf — a callback that came back without a code', () => {
  it('no code and no error is a page opened directly: start again, blame nobody', () => {
    for (const error of [null, '']) {
      const cause = callbackFailureOf(error)
      expect(cause.action).toBe('restart')
      expect(cause.reason).toBeNull()
      expect(cause.text).toMatch(/no sign-in to finish here/i)
      expect(cause.text).toMatch(/start the sign-in again/i)
    }
  })

  it('access_denied says it was cancelled or declined, offers to start again, and does not blame the platform', () => {
    const cause = callbackFailureOf('access_denied')
    expect(cause.action).toBe('restart')
    expect(cause.reason).toBe('access_denied')
    expect(cause.text).toMatch(/canceled or declined/i)
    expect(cause.text).toMatch(/start the sign-in again/i)
    expect(cause.text).not.toMatch(/platform|fault|unavailable|misconfigured/i)
  })

  it('an answer that the person has to do something (login_required and its kin) is a start again, in its own words, and never "tell an administrator"', () => {
    for (const error of ['login_required', 'interaction_required', 'consent_required', 'account_selection_required']) {
      const cause = callbackFailureOf(error)
      expect(cause.action, error).toBe('restart')
      expect(cause.reason, error).toBe(error)
      expect(cause.text, error).toMatch(/another step/i)
      expect(cause.text, error).not.toMatch(/administrator|cancelled|declined|not set up/i)
    }
  })

  it('login_required is decided by the trip: a start again after the second round or the sign-in, not on the sign-out trip, where it is the normal answer', () => {
    expect(callbackFailureOf('login_required', { trip: 'second-round' }).action).toBe('restart')
    expect(callbackFailureOf('login_required', { trip: 'sign-in' }).action).toBe('restart')
    expect(callbackFailureOf('login_required', { trip: 'sign-out' }).action).not.toBe('restart')
    expect(callbackFailureOf('login_required', { trip: 'sign-out' }).text).not.toMatch(/another step/i)
  })

  it('a sign-in page left open too long (temporarily_unavailable + authentication_expired) says it expired, and the description is never shown', () => {
    const cause = callbackFailureOf('temporarily_unavailable', { description: 'authentication_expired' })
    expect(cause.action).toBe('restart')
    expect(cause.text).toMatch(/expired/i)
    expect(cause.text).not.toMatch(/authentication_expired|busy|just now/i)
    expect(JSON.stringify(cause)).not.toContain('authentication_expired')
    // Any other description, or none, keeps the busy-provider text; a description alone changes no other error.
    expect(callbackFailureOf('temporarily_unavailable', { description: 'something else' }).text).toMatch(/just now/i)
    expect(callbackFailureOf('temporarily_unavailable').text).toMatch(/just now/i)
    expect(callbackFailureOf('invalid_request', { description: 'authentication_expired' }).action).toBe('escalate')
  })

  it('a refused request (RFC 6749 §4.1.2.1) is configuration: tell an administrator, no retry', () => {
    for (const error of ['invalid_request', 'unauthorized_client', 'unsupported_response_type', 'invalid_scope']) {
      const cause = callbackFailureOf(error)
      expect(cause.action, error).toBe('escalate')
      expect(cause.reason, error).toBe(error)
      expect(cause.text, error).toMatch(/retrying will not help/i)
      expect(cause.text, error).toMatch(/administrator/i)
      expect(cause.text, error).not.toMatch(/retry shortly|in a moment/i)
    }
  })

  it('server_error and temporarily_unavailable are the two where trying again may help', () => {
    for (const error of ['server_error', 'temporarily_unavailable']) {
      const cause = callbackFailureOf(error)
      expect(cause.action, error).toBe('restart')
      expect(cause.text, error).toMatch(/start the sign-in again in a moment/i)
      expect(cause.text, error).toMatch(/if it keeps happening/i)
      expect(cause.text, error).not.toMatch(/retrying will not help/i)
    }
  })

  it('an unrecognised error code escalates without promising a retry, and keeps the code for the administrator', () => {
    const cause = callbackFailureOf('some_new_provider_error')
    expect(cause.action).toBe('escalate')
    expect(cause.reason).toBe('some_new_provider_error')
    expect(cause.text).toMatch(/retrying will not help/i)
  })

  it('an `error` that is not shaped like a code is never echoed: the URL is anyone\'s to write', () => {
    // A link to /auth?error=... must not put a sentence of the sender's choosing on this origin,
    // not even inside "(cause)". The classification still happens — as an unknown refusal.
    for (const error of ['Call 555-0100 to restore access', '<img src=x onerror=alert(1)>', 'a'.repeat(41), 'ACCESS_DENIED']) {
      const cause = callbackFailureOf(error)
      expect(cause.reason, error).toBeNull()
      expect(cause.text, error).not.toContain(error)
      expect(cause.action, error).toBe('escalate')
    }
  })
})

describe('LOGIN_FAILURE_TITLE', () => {
  it('a restart is "Sign-in not completed": none of its causes is an authentication that failed', () => {
    expect(LOGIN_FAILURE_TITLE.restart).toBe('Sign-in not completed')
    expect(LOGIN_FAILURE_TITLE.escalate).toBe('Sign-in unavailable')
    expect(LOGIN_FAILURE_TITLE['request-access']).toBe('Access not granted')
  })
})

describe('a callback carrying a code the page will not exchange', () => {
  it('a state mismatch is a restart that blames nobody', () => {
    expect(CALLBACK_STATE_MISMATCH.action).toBe('restart')
    expect(CALLBACK_STATE_MISMATCH.text).toMatch(/wasn’t started in this browser/i)
    expect(CALLBACK_STATE_MISMATCH.text).toMatch(/link was already used/i)
    expect(CALLBACK_STATE_MISMATCH.text).not.toMatch(/platform|fault|administrator/i)
  })

  it('no matching strategy is the install\'s fault: platform-fault copy, with its own cause', () => {
    expect(CALLBACK_NO_STRATEGY.action).toBe('escalate')
    expect(CALLBACK_NO_STRATEGY.reason).toBe('NoMatchingStrategy')
    expect(CALLBACK_NO_STRATEGY.text).toMatch(/retrying will not help/i)
    expect(CALLBACK_NO_STRATEGY.text).not.toMatch(/retry shortly/i)
  })
})

describe('strategiesFailureOf — /strategies could not be read', () => {
  it('unreachable, 502, 503 and 504 are transient: a restart on the callback, "try again in a moment" on the login page', () => {
    const transient = [
      { kind: 'unreachable' as const },
      { kind: 'status' as const, status: 502 },
      { kind: 'status' as const, status: 503 },
      { kind: 'status' as const, status: 504 },
    ]
    for (const failure of transient) {
      const label = JSON.stringify(failure)
      const callback = strategiesFailureOf(failure, 'callback')
      expect(callback.action, label).toBe('restart')
      expect(callback.text, label).toMatch(/start the sign-in again in a moment/i)
      // On the login page nothing was started, so "Sign-in not completed" would be false.
      const login = strategiesFailureOf(failure, 'login')
      expect(login.action, label).toBe('escalate')
      expect(login.text, label).toMatch(/try again in a moment/i)
      expect(login.text, label).not.toMatch(/retrying will not help/i)
    }
  })

  it('any other status, a body that is not a list, or an unknown error is configuration: no retry promised', () => {
    const permanent = [
      { kind: 'status' as const, status: 404 },
      { kind: 'status' as const, status: 401 },
      { kind: 'status' as const, status: 500 },
      { kind: 'unusable' as const },
      null,
    ]
    for (const failure of permanent) {
      for (const page of ['callback', 'login'] as const) {
        const cause = strategiesFailureOf(failure, page)
        expect(cause.action, JSON.stringify(failure)).toBe('escalate')
        expect(cause.text, JSON.stringify(failure)).toMatch(/retrying will not help/i)
      }
    }
  })

  it('the cause names the failure for whoever has to look it up', () => {
    expect(strategiesFailureOf({ kind: 'status', status: 404 }, 'login').reason).toBe('StrategiesHTTP404')
    expect(strategiesFailureOf({ kind: 'unreachable' }, 'login').reason).toBe('StrategiesUnreachable')
    expect(strategiesFailureOf({ kind: 'unusable' }, 'login').reason).toBe('StrategiesUnusable')
    expect(strategiesFailureOf(null, 'login').reason).toBe('StrategiesFailed')
  })
})

describe('the password form\'s own failures', () => {
  it('a strategy with no path is configuration, never a credential problem', () => {
    expect(STRATEGY_WITHOUT_PATH.action).toBe('escalate')
    expect(STRATEGY_WITHOUT_PATH.text).not.toMatch(/username|password|credentials were not accepted/i)
    expect(STRATEGY_WITHOUT_PATH.text).toMatch(/retrying will not help/i)
  })

  it('a sign-in call with no answer says the platform could not check, and that a retry may help', () => {
    expect(LOGIN_NO_ANSWER.action).toBe('escalate')
    expect(LOGIN_NO_ANSWER.text).toMatch(/could not check your credentials/i)
    expect(LOGIN_NO_ANSWER.text).toMatch(/retry shortly/i)
  })
})

describe('a second factor at sign-in (authn#255)', () => {
  it('SecondFactorRequired is one more step, on either flow, and not a credential problem', () => {
    for (const flow of ['redirect', 'password'] as const) {
      const cause = loginFailureCauseOf(403, body('SecondFactorRequired'), flow)
      expect(cause.action).toBe('second-factor')
      expect(cause.reason).toBe('SecondFactorRequired')
      expect(cause.text).toMatch(/second factor/i)
      expect(cause.text).not.toMatch(/credentials|password|check them/i)
      expect(LOGIN_FAILURE_TITLE[cause.action]).toBe('One more step')
    }
  })

  it('SignInMethodNotAllowed says the way of signing in cannot confirm one, and promises no retry', () => {
    for (const flow of ['redirect', 'password'] as const) {
      const cause = loginFailureCauseOf(403, body('SignInMethodNotAllowed'), flow)
      expect(cause.action).toBe('method-not-allowed')
      expect(LOGIN_FAILURE_TITLE[cause.action]).toMatch(/can’t confirm a second factor/i)
      expect(cause.text).not.toMatch(/try again|retry|credentials/i)
    }
  })

  it('neither says an account is locked', () => {
    for (const reason of ['SecondFactorRequired', 'SignInMethodNotAllowed']) {
      const cause = loginFailureCauseOf(403, body(reason), 'redirect')
      expect(`${LOGIN_FAILURE_TITLE[cause.action]} ${cause.text}`).not.toMatch(/locked|blocked|suspended|too many/i)
    }
  })
})
