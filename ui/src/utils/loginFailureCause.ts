/**
 * Why a login was refused, and whether the person signing in can do anything about it.
 *
 * WHY THIS EXISTS. `Login.tsx` rendered every failure as `Login error (500: Internal Server
 * Error)` — the raw status and nothing else — so a misconfigured cluster and a mistyped password
 * looked identical to whoever was typing. Someone whose LDAP server is down was told to check their
 * password. That is the same defect `authFailureCause.ts` exists to fix for resource 401s; the login
 * form never got the same treatment.
 *
 * authn 0.32.0 makes the distinction available: a refusal of the CALLER is 401/403, and authn's own
 * inability to check is 5xx, with the specific cause in `details.causes[0].reason`. Before that
 * release authn answered 403 for its own failures too, so no classification was possible.
 *
 * authn 0.35.0 brought the oidc and oauth routes into the same contract (#81) — before it they
 * answered `417`/`500` with no cause at all, so the social-login path could not be classified
 * either and `Auth.tsx` still showed the raw status. That release is why `flow` exists below.
 *
 * THE CONTRACT THIS RELIES ON, from authn's docs/api.md: causes are only ever ADDED, never renamed,
 * and a cause never changes its code. That is what makes the fall-through below safe — an unknown
 * cause is a cause newer than this file, not a broken one, so it degrades to the status-code
 * reading rather than to "unknown error".
 *
 * WHAT THIS DELIBERATELY DOES NOT DO. It does not distinguish an unknown user from a wrong
 * password. authn returns one fixed `InvalidCredentials` message for both, on purpose, so the form
 * cannot be used to enumerate usernames. Nothing here should undo that. It also never surfaces the
 * IdP's own error text: authn keeps that in its log precisely because it names internal endpoints.
 */

import { type AppMessageKey, t } from '../i18n'

import { retryAtOf } from './signInHold'
import type { StrategiesFailure } from './strategies'

/** The failure body authn sends: a Kubernetes `Status`. Only the fields this reads. */
export interface LoginFailureBody {
  code?: unknown
  details?: {
    causes?: { message?: unknown; reason?: unknown }[]
  }
  message?: unknown
}

/**
 * Which sign-in produced the failure, because THE STATUS-CODE READING IS NOT THE SAME FOR BOTH.
 *
 * `password` — the person typed a username and a password, so a 4xx plausibly means they typed it
 * wrong, and "check them and try again" is the useful default for a cause this file has not met.
 *
 * `redirect` — an oidc/oauth round trip. The person typed NOTHING; they clicked a button and came
 * back with a code. A 4xx here is never their text to correct, so the same fall-through that is
 * right for `password` would tell someone to check credentials on a page that has no password
 * field — the exact defect this file was written to remove, in a new shape.
 *
 * This is a required argument rather than a defaulted one: a third sign-in added later must answer
 * the question rather than inherit whichever answer happened to be the default.
 */
export type LoginFlow = 'password' | 'redirect'

/**
 * What the person should do, which is the only distinction a sign-in page needs to draw.
 *
 * An earlier version of this file argued that `retype` and `escalate` were the whole set, because
 * "a login form has exactly two useful outcomes". That was right for a password form and
 * incomplete for a redirect flow: authn's `AuthorizationCodeRejected` is neither — there is
 * nothing to retype, and no administrator is needed for the ordinary case. authn's own guidance for
 * it is "start the sign-in again", so `restart` is a third real outcome rather than an invented one.
 *
 * `request-access` is the fourth, for the same reason: authn's `GroupNotAllowed` is a person whose
 * identity provider signed them in and whom this control plane then declined to admit. Nothing is
 * wrong to retype, starting over returns the same answer, and nothing is broken for an
 * administrator to repair — what is missing is a grant, and only the person can go and ask for it.
 * authn's own guidance for it is "Ask for access". Folding it into `escalate` told that person the
 * platform could not check their credentials and to retry shortly — wrong on both counts.
 *
 * `busy` is a sign-in the service turned away, or could not finish in time, because it has too much to do just now. Nothing is wrong
 * with the person, the account or the setup: the same sign-in works in a moment, and the page offers it as "Try again" after the wait.
 */
export type LoginFailureAction = 'busy' | 'escalate' | 'method-not-allowed' | 'policy-refused' | 'request-access' | 'restart' | 'retype' | 'second-factor'

/**
 * The heading for each action, shared by the callback page's <Result> and both pages'
 * notifications.
 *
 * A Record, not a ternary, so that a new action has to choose its own title here rather than
 * inherit the ternary's else. `request-access` would otherwise have read "Authentication error" —
 * wrong for a person whose authentication worked and who was refused only admission.
 *
 * `restart` is "Sign-in not completed", not "Authentication error": every restart cause is an
 * attempt that did not finish — a cancelled consent, a spent code, a lost verifier — and none of
 * them is an authentication that failed.
 */
export const LOGIN_FAILURE_TITLE: Record<LoginFailureAction, string> = {
  // Getters, so the text is read when it is shown, in the locale then in force, not once at import.
  get busy() { return t('app.auth.login-failure.title.restart') },
  get escalate() { return t('app.auth.login-failure.title.escalate') },
  get 'method-not-allowed'() { return t('app.auth.method-not-allowed.title') },
  get 'policy-refused'() { return t('app.auth.login-failure.title.policy-refused') },
  get 'request-access'() { return t('app.auth.login-failure.title.request-access') },
  get restart() { return t('app.auth.login-failure.title.restart') },
  get retype() { return t('app.auth.login-failure.title.retype') },
  get 'second-factor'() { return t('app.auth.second-factor.title') },
}

export interface LoginFailureCause {
  /** What to do about it. */
  action: LoginFailureAction
  /** authn's cause, when it sent one. Null when the body carried none — see `causeOf`. */
  reason: string | null
  /** Only for `busy`: the moment (epoch ms) "Try again" becomes active. Absent when the service named no wait: it is active at once. */
  retryAt?: number
  /** What to show the person. Never authn's own `message`: see below. */
  text: string
  /** A heading of its own, in place of the one the action has (`failureTitleOf`). */
  title?: string
}

/** The heading of a failure: its own when it has one, else the action's. */
export const failureTitleOf = (cause: Pick<LoginFailureCause, 'action' | 'title'>): string => cause.title ?? LOGIN_FAILURE_TITLE[cause.action]

/*
 * The causes authn documents for the login routes.
 *
 * THE SOURCE OF TRUTH IS authn's `docs/api.md`, which enumerates every cause with its code. At
 * authn 0.36.0 it lists 46, and those are exactly the 46 `CauseType` constants in authn's source.
 * It is NOT the release notes for any one version. Those tables cover only what that release
 * changed, and reading one as though it were the whole contract is exactly how the four ID-token
 * 403s below went unhandled here. The `(0.35.0)` markers record when a cause appeared, as a reading
 * aid; they do not mean this list came from that release.
 *
 * WHAT WAS AND WAS NOT CHECKED. An earlier version of this comment said the list here had been
 * checked against all 45 documented causes. What had been checked was the DOCUMENT against authn's
 * SOURCE — not this file against the document. `GroupNotAllowed` has been in docs/api.md since
 * authn 0.34.0 and was missing here until a person refused by allowedGroups was told to retry
 * shortly; `MissingCodeVerifier` (0.36.0) was missing too.
 *
 * It happened a third time. authn 0.41.0 and 0.42.0 added three refusals that EVERY credential-
 * issuing login can send (docs/api.md, "Refusals every login shares") — `UsernameUnavailable`,
 * `SystemGroupNotAllowed`, `PlatformGroupNotAllowed` — in a table of their own, above the per-route
 * tables, so a reader going route by route never met them. They fell through: "check them and try
 * again" on the password form. See ACCOUNT_REFUSED_REASONS.
 *
 * As of authn 0.43.1 docs/api.md lists 55 distinct causes, and this file names every one the
 * basic, ldap, oidc and oauth login routes can send — the shared table included. The 17 it does
 * NOT name belong to `/oidc/stepup` (4), `/serviceaccount/login` (7) and `/delegate` (6), which
 * neither sign-in page calls. `InsufficientAssurance` and `StaleAuthentication` are two of those
 * four: authn raises them only in its step-up check, which /oidc/login never runs, and the step-up
 * exchange is `authFailureCause.ts`'s to read, not this file's.
 *
 * authn's own `TestEveryCauseIsDocumented` fails its build if the source declares a cause with no
 * row in that document, so the document is complete by construction.
 *
 * Grouped by what the person can do, NOT by status code, because that is the only question the
 * page has to answer. authn's "Caller should" column answers it for every cause, and where that
 * column and the status code disagree — a 500 marked "Tell an administrator" — the column wins. The codes are recorded in the comments so a reader can line this up against
 * authn's docs without going to look.
 */

/*
 * 403 InvalidCredentials — wrong password OR unknown user, one fixed message for both.
 * 401 MissingCredentials — no Authorization header. The form always sends one, so this should be
 *     unreachable from here; it is listed because reachable-by-another-caller is not the same as
 *     impossible, and a 401 arriving here must not read as a server fault.
 */
const RETYPE_REASONS = new Set([
  'InvalidCredentials',
  'MissingCredentials',
])

/*
 * 403 AuthorizationCodeRejected (0.35.0) — the IdP refused the authorization code. It is ONE cause
 *     covering expired, already-used, wrong PKCE verifier, AND redirect_uri mismatch, because
 *     RFC 6749 §5.2 gives all of them the single `invalid_grant` answer and the only thing that
 *     separates them is the IdP's non-standardised `error_description`. authn deliberately will not
 *     guess a split from free text.
 *
 *     So starting over fixes the common cases and CANNOT fix the others: a redirect_uri mismatch or
 *     a bad verifier rejects every fresh code the same way. authn confirmed that directly, which is
 *     why the copy below says "if it happens twice" rather than only "try again" — a loop that
 *     cannot terminate has to hand off, and authn logs the IdP's full answer at warn with
 *     cause=AuthorizationCodeRejected, so there is a real line for an administrator to read.
 */
const RESTART_REASONS = new Set([
  'AuthorizationCodeRejected',
])

/*
 * 400 MissingCodeVerifier (0.36.0) — the OIDCConfig is a public client (no clientSecret) and the
 *     callback brought no X-Code-Verifier. authn answers it BEFORE calling the IdP, so — unlike
 *     AuthorizationCodeRejected — nothing was refused: this browser simply had no verifier to send.
 *     It needs its own copy for that reason; RESTART's "the code … was refused" would be false.
 *
 *     Where a portal-started sign-in loses it. SocialLogin keeps the verifier, beside the state, in
 *     LOCALSTORAGE (`KrateoSLV`, frontend#609) — per origin and shared by every tab of the browser,
 *     so a callback in another tab of the same browser still finds it. Auth.tsx takes both on the
 *     first callback load. So the verifier is missing when:
 *       - the callback page is reloaded — the first load spent it; with no state left either, the
 *         page exchanges the code with no verifier, and authn answers this
 *       - the callback lands in another browser, profile or private window, or storage was cleared
 *     Starting over fixes every one of those. It cannot fix the two repeatable causes:
 *       - the portal is not a secure context (plain http), so `crypto.subtle` is absent, no
 *         challenge is computed, and no verifier is ever stored — every attempt fails alike
 *       - the OIDCConfig's redirectURI is on a different origin from the page the sign-in started
 *         on, so the callback reads another origin's storage, which never held the verifier
 *     Hence "if it keeps happening, tell an administrator" — the same hand-off RESTART carries,
 *     and for the same reason: a loop that cannot terminate has to end somewhere.
 *
 *     authn's docs say "Fix the client" for it. That is written for a client that NEVER sends a
 *     verifier. The portal always sends one when it sent a challenge, and it only fails to send a
 *     challenge in the plain-http case above, so for the portal the ordinary cause is a verifier
 *     that was stored and then lost.
 */
const RESTART_HERE_REASONS = new Set([
  'MissingCodeVerifier',
])

/*
 * 403 GroupNotAllowed (0.34.0) — the OIDCConfig sets `spec.allowedGroups` and the person holds none
 *     of them (read after the RESTAction, and after authn strips its reserved `krateo:loa:` groups).
 *     The sign-in itself SUCCEEDED: the IdP authenticated them, the code was redeemed, the ID token
 *     validated. Only admission was refused. authn's docs/api.md: "Caller should — Ask for access".
 *
 *     It is oidc-only. OAuthConfig has no `allowedGroups`, so /oauth/login cannot send it; the set is
 *     consulted for every flow anyway, because the classification follows the cause, not the route.
 *
 *     Before this set existed it fell through: an unknown 403 on a redirect escalates, and the
 *     person was told "the platform could not check your credentials … retry shortly". Every word
 *     of that was false for them — the credentials were checked, and no retry admits someone who is
 *     not in the group.
 */
const REQUEST_ACCESS_REASONS = new Set([
  'GroupNotAllowed',
])

/*
 * authn's name guard: refusals that come AFTER the identity is proven and before anything is minted,
 * on every login that issues a credential — basic, ldap, oauth and oidc alike (docs/api.md,
 * "Refusals every login shares"). authn's guidance for all three is "Tell an administrator".
 *
 *   403 UsernameUnavailable      (0.41.0) authn will not issue this username to this identity: it
 *                                was issued to another identity, an administrator provisioned it as
 *                                a basic User or ServiceAccount mapping, a RoleBinding or
 *                                ClusterRoleBinding already grants rights to it, or it is reserved
 *                                (`system*`, `kube-*`, `krateo:*`, `admin`, …). Since 0.43.0 also an
 *                                identity that arrives with no username at all. The response says
 *                                only that the name is not available; authn's warn line says why.
 *   403 SystemGroupNotAllowed    (0.41.0) the identity carries a `system:` group — a prefix
 *                                Kubernetes reserves for identities the apiserver vouches for.
 *   403 PlatformGroupNotAllowed  (0.42.0) an identity SOURCE (ldap, oauth, oidc) asserted a
 *                                `krateo:` group, which carries platform rights and comes only from
 *                                identities an administrator provisions.
 *
 * WHY NONE OF THE EXISTING COPY FITS.
 *   - Not REFUSED. These are 403s, so the password form's fall-through read them as "check them and
 *     try again" — but the password WAS right. That is the defect this set removes.
 *   - Not NOT_ADMITTED, though GroupNotAllowed is also a proven identity refused admission. Its
 *     remedy is a GRANT the person can ask for ("Ask for access"). Here no grant helps: the name or
 *     a group the identity brings is itself the problem, and only an administrator can change what
 *     the directory, the IdP or the RESTAction asserts, or what the cluster has already bound.
 *   - Not PLATFORM_FAULT. Nothing on the platform is broken, and "a fault on the platform's side"
 *     would send an administrator looking for an outage. It is this ONE account that cannot be
 *     admitted as it is set up; everyone else signs in fine.
 *   - Not PLATFORM. "retry shortly" is false: the guard answers the same on every attempt.
 *
 * So they escalate — what the person should do is tell an administrator, which is `escalate` — with
 * copy of their own, the same way `AmbiguousUser` (a directory problem with one person's entry)
 * does. The cause rides along in `reason`, and it is the administrator's way in: the copy cannot
 * say which of the three it was without repeating authn's reason in prose, and for
 * UsernameUnavailable authn deliberately does not say which rule fired.
 */
const ACCOUNT_REFUSED_REASONS = new Set([
  'PlatformGroupNotAllowed',
  'SystemGroupNotAllowed',
  'UsernameUnavailable',
])

/*
 * 403 TokenExpired — the ID token the IdP just issued has an `exp` more than authn's one-minute
 *     clock skew in the past. authn's docs/api.md: "Start the sign-in again" — and "Repeating means
 *     the clocks of authn and the IdP disagree".
 *
 *     So it is a restart, not an escalation. It used to sit with the three refusals below and say
 *     "Retrying will not help", which contradicts authn: an ID token that was merely slow to arrive
 *     is replaced by a fresh one. What a fresh attempt cannot fix is skewed clocks, and that is the
 *     only thing the hand-off in the copy names.
 *
 * NOTE ON `TokenExpired`, WHICH IS A COLLISION WAITING TO BE MISREAD. `authFailureCause.ts` also
 * knows a `TokenExpired`, and treats it as "your session ended, sign in again". That is a DIFFERENT
 * token: there it is the caller's own Krateo session token on a resource 401; here it is the ID
 * token the IdP just issued, on the login route. Same string, different subject, and the right
 * advice differs — this one's repeat is a clock problem for an administrator, which a session
 * expiry never is — so do not unify them.
 */
const RESTART_CLOCK_REASONS = new Set([
  'TokenExpired',
])

/*
 * The IdP's RESPONSE was refused, rather than the person or the code — all 403, and authn's own
 * comment on them is "retrying unchanged fails again":
 *
 *   403 IDTokenInvalid     the ID token did not validate
 *   403 IssuerMismatch     `iss` is not the configured issuer
 *   403 AudienceMismatch   `aud` is not this client
 *
 * These escalate, like any platform failure, but they must NOT carry the ordinary platform copy,
 * because that says "retry shortly" — and for an issuer or audience mismatch every retry produces
 * the same refusal. An OIDCConfig pointing at the wrong issuer fails identically forever, and
 * telling someone to wait and try again sends them round a loop with no exit.
 */
const PLATFORM_REFUSAL_REASONS = new Set([
  'AudienceMismatch',
  'IDTokenInvalid',
  'IssuerMismatch',
])

/*
 * authn's own failures that a retry CAN fix: authn's docs/api.md gives each of these "Retry later"
 * — a dependency failed, possibly for a moment. They carry PLATFORM's "retry shortly".
 *
 * THE LINE IS authn's GUIDANCE, NOT THE STATUS CODE. Every cause here is a 500, but so are seven
 * causes authn marks "Tell an administrator" — a configuration problem that fails identically until
 * someone fixes it. Those are in PLATFORM_FAULT_REASONS below. Reading "500" as "retry" gave all
 * seven the "retry shortly" copy, which for them is false.
 *
 *   500  IssuanceFailed             could not mint the token
 *   500  LDAPConfigLookupFailed     could not read the LDAPConfig
 *   500  LDAPUnavailable            the directory is unreachable
 *   500  PasswordLookupFailed       could not read the password key
 *   500  UserLookupFailed           could not read the User
 *   500  TokenExchangeFailed        (0.35.0) token endpoint unreachable/failing, invalid_client
 *   500  OIDCConfigLookupFailed     (0.35.0)
 *   500  OAuthConfigLookupFailed    (0.35.0)
 *   500  OIDCDiscoveryFailed        (0.35.0)
 *   500  ClientSecretLookupFailed   (0.35.0)
 *   500  UserInfoFailed             (0.35.0)
 *   500  RESTActionFailed           (0.35.0) — see the note below
 *
 * NOTE ON `RESTActionFailed`. Before authn#143 it covered two different failures, and authn's
 * tables gave it two answers: "Retry later" on /oidc/login, and "Tell an administrator" on
 * /oauth/login (an answer with no `subject`, or an OAuthConfig with no restActionRef). authn#143 split
 * them. `RESTActionFailed` now means only that snowplow could not resolve the RESTAction, or nothing
 * answered: "Retry later" on both routes, so it stays here. The other half is
 * `RESTActionIdentityInvalid`, in PLATFORM_FAULT_REASONS below.
 */
const ESCALATE_REASONS = new Set([
  'ClientSecretLookupFailed',
  'IssuanceFailed',
  'LDAPConfigLookupFailed',
  'LDAPUnavailable',
  'OAuthConfigLookupFailed',
  'OIDCConfigLookupFailed',
  'OIDCDiscoveryFailed',
  'PasswordLookupFailed',
  'RESTActionFailed',
  'TokenExchangeFailed',
  'UserInfoFailed',
  'UserLookupFailed',
])

/*
 * Failures that are OURS — the portal's or the install's — and that no retry can change. They used
 * to share PLATFORM's copy, which says "retry shortly": the same class of wrong advice this file
 * exists to remove, because each of these fails identically on every attempt. authn's guidance for
 * every one is "Fix the client" or "Tell an administrator", never "Retry later".
 *
 *   the portal sent a request authn cannot act on. authn: "Fix the client" — and the client is us.
 *   400  MissingConfigName          (0.35.0) no ?name=. Both pages build the request from authn's
 *                                   own /strategies entry (Auth.tsx from its `name`, Login.tsx from
 *                                   its `path`), so only a broken entry or a portal bug produces it.
 *   400  MissingAuthorizationCode   (0.35.0) no X-Auth-Code, or an empty one. NOT a restart case:
 *                                   Auth.tsx exchanges only when the callback carries a non-empty
 *                                   `?code=`, and sends it as that header unchanged. A callback that
 *                                   arrives WITHOUT a code never reaches authn at all. So this needs
 *                                   something between the browser and authn dropping the header —
 *                                   an install fault, and the next attempt meets the same proxy.
 *   400  InvalidRequestBody         (0.35.0) the ldap body is not JSON. The page writes it with JSON.stringify
 *                                   (utils/credentialRequest), so this needs something in between.
 *
 *   the named config does not exist. authn: "Tell an administrator". The method list both pages
 *   offer comes from authn's own /strategies, so offering a method that is not there is our bug or
 *   a broken install, never something to retype — and it does not appear by waiting.
 *   404  LDAPConfigNotFound
 *   404  OIDCConfigNotFound         (0.35.0)
 *   404  OAuthConfigNotFound        (0.35.0)
 *
 *   authn's own 500s whose guidance is "Tell an administrator": configuration, not a moment's
 *   outage. These were all in ESCALATE_REASONS, and so all said "retry shortly".
 *   500  IssuerUnknown              the OIDCConfig has neither discoveryURL nor issuer
 *   500  IssuerConflict             spec.issuer differs from the discovery document's issuer
 *   500  OIDCConfigInvalid          (0.35.0) authorize/token endpoint known from neither spec nor
 *                                   discovery
 *   500  LDAPConfigInvalid          the LDAPConfig is unusable
 *   500  PasswordSecretMissing      the User's password Secret is absent
 *   500  LDAPBindFailed             authn's OWN service-account bind was refused — not the person's
 *   500  LDAPSearchFailed           the directory search errored
 */
const PLATFORM_FAULT_REASONS = new Set([
  // authn#143 (released after 0.44.0): the RESTAction was resolved, but its answer isn't a usable
  // identity (a field with the wrong type, no `subject` on oauth, or an OAuthConfig with no
  // restActionRef). authn: "Tell an administrator", on /oidc/login and /oauth/login. Every attempt
  // fails the same way until the RESTAction or the config is fixed.
  'RESTActionIdentityInvalid',
  'InvalidRequestBody',
  'IssuerConflict',
  'IssuerUnknown',
  'LDAPBindFailed',
  'LDAPConfigInvalid',
  'LDAPConfigNotFound',
  'LDAPSearchFailed',
  'MissingAuthorizationCode',
  'MissingConfigName',
  'OAuthConfigNotFound',
  'OIDCConfigInvalid',
  'OIDCConfigNotFound',
  'PasswordSecretMissing',
])

/** The first cause's reason, or null when the body is not authn's shape or carries none. */
const causeOf = (body: unknown): string | null => {
  if (typeof body !== 'object' || body === null) { return null }
  const causes = (body as LoginFailureBody).details?.causes
  if (!Array.isArray(causes) || causes.length === 0) { return null }
  const [first] = causes as unknown[]
  // A body whose first cause is not an object is not authn's shape: no cause, not a throw.
  if (typeof first !== 'object' || first === null) { return null }
  const { reason } = first as { reason?: unknown }
  return typeof reason === 'string' && reason !== '' ? reason : null
}

/*
 * 403 CredentialRefused (authn#195) — a cluster policy refused the credential the sign-in was about to
 * be issued. It comes from every login strategy (basic, ldap, oidc, oauth), `/oidc/stepup` and
 * `/delegate`, so it is read HERE, in the one parser they share.
 *
 * The password was right and the identity proven, so neither "check them and try again" nor "start the
 * sign-in again" is true: the same policy refuses every attempt. Hence its own action, with copy that
 * never suggests a retry and a page that offers no retry control.
 *
 * `details.causes[0].policyCode` is an OPTIONAL code the policy declared (authn passes only a validated
 * `[krateo:<code>]` taken from an admission denial). It SELECTS our own text; neither the code nor
 * authn's `message` is ever shown. An unknown or absent code gets the generic text.
 */
const POLICY_REFUSED: AppMessageKey = 'app.auth.login-failure.policy-refused'
const POLICY_REFUSED_BY_CODE: Record<string, AppMessageKey> = {
  'trial-expired': 'app.auth.login-failure.policy-refused.trial-expired',
}

const policyCodeOf = (body: unknown): string | null => {
  if (typeof body !== 'object' || body === null) { return null }
  const causes = (body as { details?: { causes?: unknown } }).details?.causes
  if (!Array.isArray(causes) || causes.length === 0) { return null }
  const code = (causes[0] as { policyCode?: unknown } | null)?.policyCode
  return typeof code === 'string' ? code : null
}

/*
 * The two 503 of a busy sign-in service (authn 0.113.0), on every sign-in route and on the step-up, both with a Retry-After:
 *   SignInLimitReached  it already works on as many sign-ins as it takes at a time: nothing was checked, done or stored.
 *   SignerTimeout       the person was authenticated, and the certificate of the sign-in was not issued in time: nothing is stored, and the
 *                       code of a redirect sign-in is used up. "Too many people" would be a guess, so it has a sentence of its own.
 * Read by the reason alone, never by the wording of the answer.
 */
const BUSY_BY_REASON: Record<string, AppMessageKey> = {
  SignInLimitReached: 'app.auth.sign-in-busy.limit',
  SignerTimeout: 'app.auth.sign-in-busy.signer-timeout',
}

const REFUSED: AppMessageKey = 'app.auth.login-failure.refused'
const PLATFORM: AppMessageKey = 'app.auth.login-failure.platform'
/*
 * For the 4xx that are ours (PLATFORM_FAULT_REASONS). Keeps PLATFORM's "not a problem with what you
 * typed" and drops its "retry shortly", which is false for every cause that reaches it.
 */
const PLATFORM_FAULT: AppMessageKey = 'app.auth.login-failure.platform-fault'
const MISCONFIGURED: AppMessageKey = 'app.auth.login-failure.misconfigured'
/*
 * Says what DID happen (the identity provider signed them in) so that it cannot be read as a
 * credential problem, and names the one person who can change the answer. No "retry": retrying
 * returns the same refusal until someone grants access.
 */
const NOT_ADMITTED: AppMessageKey = 'app.auth.login-failure.not-admitted'
/*
 * For ACCOUNT_REFUSED_REASONS. "Your sign-in worked" — the identity WAS proven, on whichever route,
 * so this cannot be read as a password problem; it says "you", not "your identity provider", because
 * it reaches the basic and ldap forms too. Then what is true of the account, without naming which
 * rule fired (authn keeps that to its log), and the one person who can change it. No "retry", no
 * "check": neither changes the answer.
 */
const ACCOUNT_REFUSED: AppMessageKey = 'app.auth.login-failure.account-refused'
/*
 * 403 UserDisabled (authn 0.69.0, authn#205) — `spec.disabled` is set on the User. The credential may
 * well be right; the account is switched off, from every login strategy. Retrying returns the same
 * refusal until an administrator enables it, so the copy says so and offers no retry.
 */
const USER_DISABLED: AppMessageKey = 'app.auth.login-failure.user-disabled'
/*
 * 403 AccountBlocked (authn, next release) — the account is blocked, at every sign-in and every step-up exchange. Like
 * UserDisabled: the credential may be right, retrying returns the same refusal, so the copy offers no retry and no other
 * sign-in method (the page offers only Sign out). Read by its cause and its status: any other 403 stays as it was.
 */
const ACCOUNT_BLOCKED: AppMessageKey = 'app.auth.login-failure.account-blocked'
/*
 * 401 SessionEnded (authn, next release; snowplow#1934 sends it on resource requests too, see authFailureCause.ts) — the
 * sign-in was ended on the server, also in the middle of signing in. It is a `restart`: the one thing to do is to sign in
 * again, by the person's own click on "Start the sign-in again". Nothing here retries by itself, and nothing loops.
 */
const SESSION_ENDED: AppMessageKey = 'app.auth.login-failure.session-ended'
const SESSION_ENDED_TITLE: AppMessageKey = 'app.auth.session-ended.title'
const SESSION_ENDED_AGAIN: AppMessageKey = 'app.auth.session-ended.sign-in-again'
const RETRY_AFTER: AppMessageKey = 'app.common.actions.service.retry-after'
const SIGN_IN_FAILED: AppMessageKey = 'app.shell.session-resume.sign-in-failed.plain'
const RESTART_HERE: AppMessageKey = 'app.auth.login-failure.restart-here'
const STALE_ID_TOKEN: AppMessageKey = 'app.auth.login-failure.stale-id-token'
const RESTART: AppMessageKey = 'app.auth.login-failure.restart'

/**
 * Classify a failed login.
 *
 * `status` leads and the cause refines it, rather than the other way round: the status code alone
 * already gives the user-facing split (per authn's own guidance), so an unrecognised cause never
 * costs us the right answer. A cause that contradicts its documented code — which the contract says
 * cannot happen — would be a bug in authn, and trusting the code is the safer failure.
 *
 * THE FALL-THROUGH DEPENDS ON `flow`, and that is the whole reason it is an argument. "4xx means the
 * caller got it wrong" is true of a password form and false of a redirect: on oidc/oauth the person
 * typed nothing, so a 4xx this file has never seen is OUR bug or a broken install, and escalating is
 * both honest and actionable. Reading an unknown 4xx as `retype` there would print "check them and
 * try again" on a page with no field to check.
 *
 * And it escalates with PLATFORM_FAULT, not PLATFORM: a refusal is an answer, not an outage, and
 * nothing says the next attempt will be answered differently. It used to say "retry shortly" — which
 * is exactly what `GroupNotAllowed` said while it was unknown here. The unknown reason still rides
 * along in `reason`, so the page can show it in "(cause)" for whoever has to look it up. An unknown
 * 5xx keeps PLATFORM: a server failure is the case where waiting can help.
 *
 * NOTE ON 300. LDAP's `AmbiguousUser` arrives as 300 with a body that, before 0.35.0, said
 * `"status":"Success"` — a quirk authn has since fixed, though nothing here ever read `status`. It is
 * classified by its CAUSE and not by its code, because a 3xx falling into the 5xx arm would tell
 * someone to call an administrator about a directory that holds two matching entries for them —
 * true, but it reads as an outage.
 */
export const loginFailureCauseOf = (
  status: number,
  body: unknown,
  flow: LoginFlow,
  signIn?: { retryAfter?: number },
): LoginFailureCause => {
  const reason = causeOf(body)

  if (reason !== null && Object.hasOwn(BUSY_BY_REASON, reason)) {
    const retryAt = retryAtOf(signIn?.retryAfter)
    return { action: 'busy', reason, ...(retryAt === undefined ? {} : { retryAt }), text: t(BUSY_BY_REASON[reason]) }
  }

  /*
   * authn#255, a second factor at sign-in. Both are 403, and both are checked BEFORE the status fall-through, which on the
   * password form reads a 403 as "retype". Neither says anything about the account: SecondFactorRequired is one more step, and
   * SignInMethodNotAllowed is the way this person signed in, which cannot prove a factor. The page names the way forward (the
   * strategy with `extensions.secondFactorAuthCodeURL`); nothing here, or there, suggests an account is locked.
   */
  if (status === 403 && reason === 'SecondFactorRequired') {
    return { action: 'second-factor', reason, text: t('app.auth.second-factor.text') }
  }
  if (status === 403 && reason === 'SignInMethodNotAllowed') {
    return { action: 'method-not-allowed', reason, text: t('app.auth.method-not-allowed.none') }
  }
  // Before the status fall-through: on the password form a 403 reads as "retype".
  if (status === 403 && reason === 'CredentialRefused') {
    const code = policyCodeOf(body)
    const key = code !== null && Object.hasOwn(POLICY_REFUSED_BY_CODE, code) ? POLICY_REFUSED_BY_CODE[code] : POLICY_REFUSED
    return { action: 'policy-refused', reason, text: t(key) }
  }
  if (status === 403 && reason === 'UserDisabled') {
    return { action: 'escalate', reason, text: t(USER_DISABLED) }
  }
  if (status === 403 && reason === 'AccountBlocked') {
    return { action: 'escalate', reason, text: t(ACCOUNT_BLOCKED) }
  }
  if (status === 401 && reason === 'SessionEnded') {
    // A SIGN-IN (the caller says so with `signIn`) that began in the second or two after a sign-out ended everything. One sentence: the wait
    // authn names (its own number, never one of ours) or, with none, to sign in again. The title says what happened. The way on is the
    // person's own click, from the beginning. Any other caller (a step-up, the dialog) keeps its sentence.
    if (signIn) {
      return {
        action: 'restart',
        reason,
        text: signIn.retryAfter === undefined ? t(SESSION_ENDED_AGAIN) : t(RETRY_AFTER, { seconds: signIn.retryAfter }),
        title: t(SESSION_ENDED_TITLE),
      }
    }
    return { action: 'restart', reason, text: t(SESSION_ENDED) }
  }
  if (reason !== null && RESTART_REASONS.has(reason)) {
    return { action: 'restart', reason, text: t(RESTART) }
  }
  if (reason !== null && RESTART_HERE_REASONS.has(reason)) {
    return { action: 'restart', reason, text: t(RESTART_HERE) }
  }
  if (reason !== null && RESTART_CLOCK_REASONS.has(reason)) {
    return { action: 'restart', reason, text: t(STALE_ID_TOKEN) }
  }
  if (reason !== null && REQUEST_ACCESS_REASONS.has(reason)) {
    return { action: 'request-access', reason, text: t(NOT_ADMITTED) }
  }
  // Before the status fall-through, which on the password form reads these 403s as "retype".
  if (reason !== null && ACCOUNT_REFUSED_REASONS.has(reason)) {
    return { action: 'escalate', reason, text: t(ACCOUNT_REFUSED) }
  }
  // Before ESCALATE_REASONS: these escalate too, but with copy that does not promise a retry.
  if (reason !== null && PLATFORM_REFUSAL_REASONS.has(reason)) {
    return { action: 'escalate', reason, text: t(MISCONFIGURED) }
  }
  if (reason !== null && RETYPE_REASONS.has(reason)) {
    return { action: 'retype', reason, text: t(REFUSED) }
  }
  if (reason !== null && PLATFORM_FAULT_REASONS.has(reason)) {
    return { action: 'escalate', reason, text: t(PLATFORM_FAULT) }
  }
  if (reason !== null && ESCALATE_REASONS.has(reason)) {
    return { action: 'escalate', reason, text: t(PLATFORM) }
  }
  if (reason === 'AmbiguousUser') {
    return {
      action: 'escalate',
      reason,
      text: t('app.auth.login-failure.ambiguous-user'),
    }
  }

  // Unknown or absent cause: fall through to the code, which authn guarantees carries the split —
  // but read it for the flow that produced it. See the note above.
  if (status >= 500) {
    return { action: 'escalate', reason, text: t(PLATFORM) }
  }
  if (flow === 'redirect') {
    return { action: 'escalate', reason, text: t(PLATFORM_FAULT) }
  }
  // A password form reads 401 and 403 as the password. A 429, or a 400 authn does not send, says nothing about what was typed:
  // the sentence is that the sign-in did not work, or, when a 429 names a wait, only that wait.
  if (status !== 401 && status !== 403) {
    const wait = status === 429 ? signIn?.retryAfter : undefined
    return { action: 'escalate', reason, text: wait === undefined ? t(SIGN_IN_FAILED) : t(RETRY_AFTER, { seconds: wait }) }
  }
  return { action: 'retype', reason, text: t(REFUSED) }
}

/*
 * THE CALLBACK THAT CARRIES NO CODE.
 *
 * The IdP sends the browser back to /auth either with `?code=` or, per RFC 6749 §4.1.2.1, with
 * `?error=` (and optionally `error_description`) — when the person cancels or declines consent, or
 * when the IdP refuses the request itself. A visit to /auth with neither is a bookmark, a reload of
 * a spent callback, or a link. None of these reaches authn, so there is no authn cause to read: the
 * `error` code is the only classification there is.
 *
 * `access_denied` is "the resource owner or authorization server denied the request". Usually the
 * person pressed Cancel; sometimes the IdP's own policy declined the account. The copy says both,
 * blames nobody, and offers the one remedy that works for the first.
 */
/*
 * The request itself was refused — configuration, so no retry helps:
 *   invalid_request            a malformed authorization request: our URL, or the OIDCConfig behind it
 *   invalid_scope              a scope the IdP does not know or will not grant this client
 *   unauthorized_client        this client may not use the code flow at this IdP
 *   unsupported_response_type  the IdP does not offer `response_type=code` to this client
 */
const IDP_CONFIG_ERRORS = new Set([
  'invalid_request',
  'invalid_scope',
  'unauthorized_client',
  'unsupported_response_type',
])
/*
 * The IdP failed, and trying again may help:
 *   server_error               RFC 6749's stand-in for a 500
 *   temporarily_unavailable    overloaded or in maintenance — the stand-in for a 503
 */
const IDP_TRANSIENT_ERRORS = new Set([
  'server_error',
  'temporarily_unavailable',
])

/*
 * The provider answered that the PERSON has to do something: sign in again (`login_required`, its own session ended between two rounds,
 * as it can between the first sign-in and the second factor), choose or confirm something (`interaction_required`, `consent_required`,
 * `account_selection_required`). Nothing is wrong with the sign-in method and nobody has to be told, so these are a start again, with a
 * sentence of their own: "declined" would be wrong, the person declined nothing.
 */
const IDP_NEEDS_THE_PERSON = new Set([
  'account_selection_required',
  'consent_required',
  'interaction_required',
  'login_required',
])

/*
 * An `error` value is shown in "(cause)" only when it is shaped like an OAuth error code. The value
 * comes from the URL, and the URL is anyone's to write: a link to /auth?error=... must not be able
 * to put a sentence on this origin. RFC 6749's own codes are all lowercase-and-underscore.
 */
const ERROR_CODE_SHAPE = /^[a-z_]{1,40}$/

const NO_SIGN_IN: AppMessageKey = 'app.auth.login-failure.no-sign-in'
const DECLINED: AppMessageKey = 'app.auth.login-failure.declined'
const NEEDS_ANOTHER_STEP: AppMessageKey = 'app.auth.login-failure.needs-another-step'
const PAGE_EXPIRED: AppMessageKey = 'app.auth.login-failure.page-expired'
const IDP_BUSY: AppMessageKey = 'app.auth.login-failure.idp-busy'
const IDP_REFUSED: AppMessageKey = 'app.auth.login-failure.idp-refused'

/**
 * Classify an oidc/oauth callback that arrived WITHOUT an authorization code, from its `?error=`.
 *
 * `error_description` is deliberately not an argument. It is free text from the URL, so rendering
 * it — even as plain text — would let any link print a message of its choosing on the portal's own
 * origin ("call this number to restore access"). The code is enough to say what happened; an
 * administrator reading the IdP's log has the description there.
 *
 * An unrecognised `error` is read like an unrecognised refusal on the redirect flow: escalate, no
 * promise that a retry helps.
 */
/** The trip the browser was on when the provider answered: the sign-in, its second round, or the sign-out round trip (`prompt=none`, where `login_required` is the normal answer). */
export type CallbackTrip = 'second-round' | 'sign-in' | 'sign-out'

/**
 * `description` is the provider's `error_description`. It is compared with ONE fixed word and never shown, never echoed and never kept:
 * the URL is anyone's to write. authn answers a sign-in page left open too long with `temporarily_unavailable` and the description
 * `authentication_expired`; that is an expired page, not a busy provider.
 */
export const callbackFailureOf = (error: string | null, options: { description?: string | null; trip?: CallbackTrip } = {}): LoginFailureCause => {
  if (error === null || error === '') {
    return { action: 'restart', reason: null, text: t(NO_SIGN_IN) }
  }
  const reason = ERROR_CODE_SHAPE.test(error) ? error : null
  if (error === 'access_denied') {
    return { action: 'restart', reason, text: t(DECLINED) }
  }
  if (error === 'temporarily_unavailable' && options.description === 'authentication_expired') {
    return { action: 'restart', reason, text: t(PAGE_EXPIRED) }
  }
  // Decided by the trip, not by the code alone: on the sign-out trip `login_required` means "no session at the provider", which is fine.
  if (IDP_NEEDS_THE_PERSON.has(error) && options.trip !== 'sign-out') {
    return { action: 'restart', reason, text: t(NEEDS_ANOTHER_STEP) }
  }
  if (IDP_TRANSIENT_ERRORS.has(error)) {
    return { action: 'restart', reason, text: t(IDP_BUSY) }
  }
  if (IDP_CONFIG_ERRORS.has(error)) {
    return { action: 'escalate', reason, text: t(IDP_REFUSED) }
  }
  return { action: 'escalate', reason, text: t(IDP_REFUSED) }
}

/*
 * THE CALLBACK THAT CARRIES A CODE THE PAGE WILL NOT EXCHANGE. Both used to leave the page on
 * "Authentication in progress..." forever: the exchange was skipped, and nothing else moved it.
 *
 * State mismatch — the returned `state` is not the one this browser stored when it started the
 * sign-in. The callback does not belong to a sign-in started here: an older tab finishing after a
 * newer attempt replaced the state, or a callback link opened a second time. The code is NOT
 * exchanged — refusing a callback that cannot be tied to this browser is the whole point of the
 * state (#583). Starting over is the remedy, and nobody did anything wrong.
 *
 * No matching strategy — /strategies offers no method of the callback's `kind` whose redirectURL
 * uses this page's protocol. The page was reached through a redirect authn's own config pointed
 * at, so a method that is now missing, or one whose redirectURL says https while the portal is
 * served over http (or the reverse), is the install's fault, and no retry changes it.
 * `NoMatchingStrategy` is the portal's own cause name, not authn's — there is no authn answer here.
 */
export const CALLBACK_STATE_MISMATCH: LoginFailureCause = {
  action: 'restart',
  reason: null,
  get text() { return t('app.auth.login-failure.callback-state-mismatch') },
}

export const CALLBACK_NO_STRATEGY: LoginFailureCause = {
  action: 'escalate',
  reason: 'NoMatchingStrategy',
  get text() { return t(PLATFORM_FAULT) },
}

/*
 * `/strategies` COULD NOT BE READ. See utils/strategies.ts for what each failure can mean: authn's
 * own handler always answers 200, so a status here is a gateway's, and a rejected fetch is authn
 * unreachable.
 *
 *   unreachable, 502, 503, 504   authn is down or restarting behind its gateway. Waiting helps.
 *   any other status             the base URL routes somewhere that is not authn (404), or a gateway
 *                                refuses the call (401/403). Configuration — no retry changes it.
 *   a 200 that is not a list     the base URL answers, but it is not authn. Configuration.
 *   an error not raised by fetchStrategies, or none   treated as configuration: nothing says waiting
 *                                will help, and promising it is the defect this file removes.
 *
 * `page` decides only how the transient case is put. On the callback the code was already spent
 * and the remedy is a fresh redirect, so it is a `restart` with the "Start the sign-in again" link.
 * On the login page nothing was started yet: "Sign-in not completed" would be false, so it
 * escalates under "Sign-in unavailable" and says to try again in a moment.
 *
 * The reasons are the portal's own names, not authn's — authn never answered.
 */
const STRATEGIES_TRANSIENT_STATUSES = new Set([502, 503, 504])

const STRATEGIES_BUSY_CALLBACK: AppMessageKey = 'app.auth.login-failure.strategies-busy-callback'
const STRATEGIES_BUSY_LOGIN: AppMessageKey = 'app.auth.login-failure.strategies-busy-login'

const strategiesReasonOf = (failure: StrategiesFailure | null): string => {
  if (failure === null) { return 'StrategiesFailed' }
  if (failure.kind === 'status') { return `StrategiesHTTP${failure.status}` }
  return failure.kind === 'unreachable' ? 'StrategiesUnreachable' : 'StrategiesUnusable'
}

export const strategiesFailureOf = (
  failure: StrategiesFailure | null,
  page: 'callback' | 'login',
): LoginFailureCause => {
  const reason = strategiesReasonOf(failure)
  const transient = failure !== null && (
    failure.kind === 'unreachable'
    || (failure.kind === 'status' && STRATEGIES_TRANSIENT_STATUSES.has(failure.status))
  )
  if (!transient) {
    return { action: 'escalate', reason, text: t(PLATFORM_FAULT) }
  }
  return page === 'callback'
    ? { action: 'restart', reason, text: t(STRATEGIES_BUSY_CALLBACK) }
    : { action: 'escalate', reason, text: t(STRATEGIES_BUSY_LOGIN) }
}

/*
 * The callback's exchange of the code got no answer within the limit (utils/signInLimit). A restart, like every
 * attempt that did not finish: the code is spent either way, so the way on is a fresh sign-in from the login page.
 * The same words as an authn that did not answer the /strategies read, because to the person it is the same event.
 */
export const CALLBACK_NO_ANSWER: LoginFailureCause = {
  action: 'restart',
  reason: 'CallbackNoAnswer',
  get text() { return t(STRATEGIES_BUSY_CALLBACK) },
}

/*
 * The exchange answered 200, and the answer holds no session (no body, a page of something in front of authn, no token). The code is spent and
 * the next attempt meets the same answer, so it is the install's fault, like a /strategies that is no list. The portal's own cause name.
 */
export const CALLBACK_UNUSABLE_ANSWER: LoginFailureCause = {
  action: 'escalate',
  reason: 'CallbackUnusableAnswer',
  get text() { return t(PLATFORM_FAULT) },
}

/*
 * The sign-in worked, and this browser would not keep it: its storage is full or closed to this site. Nobody but the person can change that, so
 * the sentence says what to do first and the way on is a new sign-in.
 */
export const SESSION_NOT_STORED: LoginFailureCause = {
  action: 'restart',
  reason: 'SessionNotStored',
  get text() { return t('app.auth.login-failure.not-stored') },
}

/*
 * A strategy with no `path` cannot be signed in to: there is no route to send the credentials to.
 * authn always sets one, so this is a broken /strategies entry — configuration, never the person's
 * credentials. It used to say "Wrong username or password, try again with different credentials".
 */
export const STRATEGY_WITHOUT_PATH: LoginFailureCause = {
  action: 'escalate',
  reason: 'StrategyWithoutPath',
  get text() { return t(PLATFORM_FAULT) },
}

/*
 * An LDAP strategy with no `name` cannot be signed in to either: `/ldap/login` needs the LDAPConfig's
 * name, and without one authn answers 400 MissingConfigName before it reads the credentials. authn
 * always sends one, so a nameless entry is a broken /strategies answer — configuration. Nothing is
 * sent: the outcome is already known.
 */
export const LDAP_STRATEGY_WITHOUT_NAME: LoginFailureCause = {
  action: 'escalate',
  reason: 'LdapStrategyWithoutName',
  get text() { return t(PLATFORM_FAULT) },
}

/** The cause for a credential URL that could not be built — see credentialLoginUrlOf. */
export const credentialUrlFailureOf = (
  reason: 'LdapStrategyWithoutName' | 'StrategyWithoutPath',
): LoginFailureCause => (reason === 'StrategyWithoutPath' ? STRATEGY_WITHOUT_PATH : LDAP_STRATEGY_WITHOUT_NAME)

/*
 * The password form was submitted with the username or the password empty. Nothing was sent, so
 * nothing was refused: REFUSED's "not accepted" would be false, and so would authn's
 * `MissingCredentials`, which means no Authorization header reached authn. It used to say "Wrong
 * username or password, try again with different credentials" — about credentials nobody had typed.
 * The form's `required` rules stop this submit today; the branch that uses this stays so that a form
 * without those rules still says what happened. No `reason`: this is the page's own check, not a
 * cause anyone needs to look up.
 */
export const CREDENTIALS_REQUIRED: LoginFailureCause = {
  action: 'retype',
  reason: null,
  get text() { return t('app.auth.login-failure.credentials-required') },
}

/* The page could not make the request from what was typed: nothing was sent. */
export const REQUEST_NOT_BUILT: LoginFailureCause = {
  action: 'retype',
  reason: null,
  get text() { return t('app.auth.login-failure.request-not-built') },
}

/* Basic sign-in ends the username at its first colon, so such a username would reach authn as another one. */
export const USERNAME_WITH_COLON: LoginFailureCause = {
  action: 'retype',
  reason: null,
  get text() { return t('app.auth.login-failure.username-colon') },
}

/*
 * The password form's call to authn did not produce an answer: the fetch was rejected (authn
 * unreachable), or a 2xx body was not JSON or not a session (something in front of authn answered
 * for it — authn's own 2xx always carries an access token). Every
 * answer authn DOES give is classified by loginFailureCauseOf and shown as a notification; this is
 * the case with no answer, which is exactly what PLATFORM describes — the platform could not check
 * the credentials, and a retry may well work.
 */
export const LOGIN_NO_ANSWER: LoginFailureCause = {
  action: 'escalate',
  reason: 'LoginNoAnswer',
  get text() { return t(PLATFORM) },
}
