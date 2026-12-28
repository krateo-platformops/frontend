import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Button, Typography } from 'antd'

import { useConfigContext } from '../../../context/ConfigContext'
import { t, useTranslation } from '../../../i18n'
import { FontAwesomeIcon } from '../../../icons/FontAwesomeIcon'
import { carryNextThroughProvider } from '../../../utils/carriedNext'
import { clearSignedOut } from '../../../utils/signedOutMark'
import { strategyLabel } from '../../../utils/strategyLabel'
import type { AuthModeType } from '../Login.types'

import styles from './SocialLogin.module.css'

/**
 * Where the state we sent is recorded, so Auth.tsx can tell "we sent a state" from "we did not".
 * Exported because that check is the other half of this contract and must not re-spell the key.
 */
export const SOCIAL_LOGIN_STATE_KEY = 'KrateoSL'

/**
 * The mark of a sign-in that THIS PAGE started by itself (pages/Auth, for a return this browser had not
 * started), as opposed to one the person started by pressing a button. It holds the new state, so it is
 * bound to that one sign-in, and it is spent with it: takeSocialLoginAttempt removes both, on every path.
 * The return of that sign-in finds its own state in the mark and knows it is the answer to the automatic
 * attempt, so a second mismatch is shown as the message it is and does not start a third.
 */
export const SOCIAL_LOGIN_AUTO_KEY = 'KrateoSLAuto'

/**
 * The mark of a sign-in that is the SECOND ROUND of one that needs a second factor (authn#255). Like the automatic mark it holds the
 * new state, so it is bound to that one sign-in, and it is spent with it by takeSocialLoginAttempt. The return of a second round that is
 * refused again for a second factor is not "one more step" a second time: it is the message that says what to wait for.
 */
export const SOCIAL_LOGIN_SECOND_ROUND_KEY = 'KrateoSL2'
const SECOND_ROUND_AGAIN = '.again'

/**
 * Where the PKCE `code_verifier` is kept between the redirect and the callback.
 *
 * It lives beside the state on purpose: the two have identical lifetimes, identical
 * take-once-and-remove semantics, and the same single-writer rule. authn cannot hold either — it is
 * stateless between the two legs and serves one `authCodeURL` to every caller, so it has nowhere to
 * keep a verifier and no way to tie one to a browser. That is why the challenge is the client's to
 * build (authn docs/behavior.md), and why this key exists here rather than server-side.
 */
export const SOCIAL_LOGIN_VERIFIER_KEY = 'KrateoSLV'

/** base64url, unpadded. Separate from the generator because the S256 challenge encodes a digest. */
const base64UrlOf = (bytes: Uint8Array): string => {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/**
 * base64url of `count` crypto-random bytes, unpadded — the shape both the state and the PKCE
 * verifier need (RFC 7636 §4.1 requires exactly this alphabet for a verifier).
 *
 * `crypto.getRandomValues` and NOT `crypto.randomUUID`/`crypto.subtle`: getRandomValues is the one
 * crypto API available in an INSECURE context, and an install reached over a bare http://<LB-IP> is
 * not a secure context. Calling a secure-context-only API on the login path blanked the entire
 * portal once already; nothing here may repeat that.
 */
const randomBase64Url = (count: number): string => {
  const bytes = new Uint8Array(count)
  crypto.getRandomValues(bytes)
  return base64UrlOf(bytes)
}

/**
 * authn's authCodeURL with `state` replaced by ours, every other parameter untouched.
 *
 * Separate from the component so it can be tested without a DOM: the bug this fixes was in string
 * handling, and the regression test for it should not need a rendered button to exercise.
 *
 * Falls back to string handling only if the URL cannot be parsed at all, which would mean authn sent
 * something that is not a URL — in that case there is nothing better to do than send it on and let
 * the browser report it, rather than navigating somewhere unintended.
 */
export const socialLoginURL = (
  authCodeURL: string,
  state: string,
  codeChallenge: string | null,
): string => {
  try {
    const url = new URL(authCodeURL)
    url.searchParams.set('state', state)
    /*
     * The challenge goes on ONLY when one was computed, and the caller stashes the verifier ONLY
     * when it went on. Those two must not come apart in either direction: a challenge sent without
     * a verifier returned fails the exchange, and a verifier returned for a flow that carried no
     * challenge is itself an error (RFC 7636 §4.6). Both arrive as AuthorizationCodeRejected, which
     * is indistinguishable from an expired code — so a mismatch here would read as "try again" and
     * never terminate.
     */
    if (codeChallenge !== null) {
      url.searchParams.set('code_challenge', codeChallenge)
      url.searchParams.set('code_challenge_method', 'S256')
    }
    return url.toString()
  } catch {
    return authCodeURL
  }
}

/**
 * A fresh PKCE `code_verifier`: 32 crypto-random bytes, base64url, 43 characters — inside RFC 7636's
 * 43..128 range and using its required alphabet.
 */
export const newCodeVerifier = (): string => randomBase64Url(32)

/**
 * The S256 challenge for a verifier, or NULL when this browser cannot compute one.
 *
 * Null is not a failure to handle later; it is the signal that PKCE must be skipped for this flow.
 * `crypto.subtle` is secure-context-only, so over a bare `http://<LB-IP>` install it is `undefined`
 * — and the honest response there is to run the flow exactly as it ran before, not to fall back to
 * `code_challenge_method=plain`, which RFC 9700 tells you not to use and which would offer the
 * appearance of protection without it.
 *
 * It is logged rather than silent: a security control that turns itself off should say so, and the
 * only reachable cause is a non-HTTPS deployment, which is actionable.
 */
/** Whether this browser can compute an S256 challenge: `crypto.subtle` exists only in a secure context. */
export const hasWebCrypto = (): boolean => typeof crypto.subtle?.digest === 'function'

/** Why an OIDC sign-in is unavailable without WebCrypto; shown beside the disabled button. */
export const oidcNeedsSecureContext = (): string => t('app.auth.social-login.needs-secure-context')

export const codeChallengeOf = async (verifier: string): Promise<string | null> => {
  if (!hasWebCrypto()) {
    console.warn(
      '[login] PKCE disabled: crypto.subtle is unavailable, which means this portal is not served '
      + 'over a secure context (HTTPS, or localhost). Serve it over HTTPS to enable PKCE.'
    )
    return null
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64UrlOf(new Uint8Array(digest))
}

/**
 * The verifier we sent a challenge for, removed as it is read. Null when we sent none.
 *
 * Read-and-remove for the same reason as the state: one login, one verifier. Leaving it behind would
 * let a later callback — including an OAuth one that carried no challenge — present a verifier that
 * is not its own, which the exchange then rejects.
 */
/**
 * The first authn release whose `/oauth/login` forwards `X-Code-Verifier` to the token endpoint
 * (authn#85). Below it, an OAuth authorization request carrying a `code_challenge` reaches the IdP
 * with no verifier behind it and EVERY login on that provider fails.
 */
const OAUTH_VERIFIER_FROM = [0, 35, 1]

/** `major.minor.patch` as numbers, ignoring any suffix. Null when it is not a version at all. */
const versionTuple = (raw: string): number[] | null => {
  const parts = /^(\d+)\.(\d+)\.(\d+)/.exec(raw.trim())
  return parts === null ? null : [Number(parts[1]), Number(parts[2]), Number(parts[3])]
}

const atLeast = (got: number[], want: number[]): boolean => {
  for (let i = 0; i < want.length; i++) {
    if (got[i] !== want[i]) { return got[i] > want[i] }
  }
  return true
}

/**
 * Whether THIS cluster's authn forwards the PKCE verifier on the oauth route.
 *
 * WHY THIS IS A RUNTIME QUESTION RATHER THAN A CONSTANT. The alternative is a hardcoded
 * `kind === 'oidc'` with a comment saying "flip this once 0.35.1 is pinned" — a condition that is
 * true-today rather than true, which is the shape that rots: if the follow-up is forgotten, OAuth
 * logins never get PKCE and nothing reports it. authn offered `/health` for exactly this, so the
 * code asks instead of assuming, and the answer corrects itself when a cluster is upgraded.
 *
 * FAILS CLOSED. Unreachable, unparseable, or older than 0.35.1 all mean no PKCE on oauth — which is
 * today's behaviour, so the worst case of a wrong answer is the status quo rather than a login
 * nobody can complete.
 *
 * Memoised per base URL: the login page may render several social buttons and a person may click
 * more than once, and this must not become a request per click.
 */
const oauthVerifierSupport = new Map<string, Promise<boolean>>()

export const authnForwardsOAuthVerifier = (baseUrl: string): Promise<boolean> => {
  const cached = oauthVerifierSupport.get(baseUrl)
  if (cached !== undefined) { return cached }
  const probe = fetch(`${baseUrl}/health`)
    .then(async (response) => {
      if (!response.ok) { return false }
      const body = await response.json() as { version?: unknown }
      const raw = typeof body.version === 'string' ? body.version : ''
      const got = versionTuple(raw)
      return got !== null && atLeast(got, OAUTH_VERIFIER_FROM)
    })
    .catch(() => false)
  oauthVerifierSupport.set(baseUrl, probe)
  return probe
}

/** Test seam: the memo is module-level and would otherwise leak between cases. */
export const __resetOauthVerifierSupport = (): void => { oauthVerifierSupport.clear() }

export const takeSocialLoginVerifier = (): string | null => {
  const sent = localStorage.getItem(SOCIAL_LOGIN_VERIFIER_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_VERIFIER_KEY)
  return sent
}

/**
 * A fresh OAuth `state`: 32 crypto-random bytes, base64url, 43 characters.
 *
 * WHY NOT Math.random (#583). This value is the portal's ENTIRE CSRF protection on the social-login
 * callback — Auth.tsx accepts the callback only when the returned state matches it — and authn never
 * stores or checks state, so nothing else is guarding that door. It used to be
 * `Math.floor(Math.random() * Date.now()).toString(36)`, which is not a CSPRNG and is not required
 * to be unpredictable.
 *
 * The part that made it worth changing rather than tolerating: authn 0.31.0 already sends 32
 * crypto-random bytes in the same shape, and the portal was overwriting that with the weaker value.
 * A strong state was available and being discarded.
 *
 * base64url rather than base64 so the value needs no escaping as a query parameter, and so it
 * matches the shape authn uses — 43 chars of [A-Za-z0-9_-], no padding.
 */
/**
 * The state we sent, removed as it is read. Null when we sent none.
 *
 * Read-and-remove in one place because the two must not come apart: leaving the value behind keeps
 * it valid indefinitely, so a later callback presenting the same state validates again (#583). It
 * removes on EVERY path, including a mismatch — a state that failed its check is spent either way,
 * and keeping it would leave exactly the window this closes.
 *
 * Here rather than in Auth.tsx so the whole contract — the key, the value, writing it, taking it —
 * lives in one file, and so it can be tested without rendering the callback page.
 */
/**
 * The state we sent AND whether the sign-in it belongs to was started by the page itself, both spent. The
 * mark counts only when it names the very state that was recorded: a mark left behind by an older attempt
 * names another state, or none, and is not this one's.
 */
export const takeSocialLoginAttempt = (): { automatic: boolean; secondRound: boolean; secondRoundAgain: boolean; state: string | null } => {
  const state = localStorage.getItem(SOCIAL_LOGIN_STATE_KEY)
  const mark = localStorage.getItem(SOCIAL_LOGIN_AUTO_KEY)
  const second = localStorage.getItem(SOCIAL_LOGIN_SECOND_ROUND_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_STATE_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_AUTO_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_SECOND_ROUND_KEY)
  // The second round's mark is the state, or the state and `.again` when it is the repeat of a second round that was refused once.
  const again = state !== null && second === `${state}${SECOND_ROUND_AGAIN}`
  return { automatic: state !== null && mark === state, secondRound: state !== null && (second === state || again), secondRoundAgain: again, state }
}

/** The recorded state, left where it is: to tell whether a return matches before anything is spent. */
export const peekSocialLoginState = (): string | null => localStorage.getItem(SOCIAL_LOGIN_STATE_KEY)

export const takeSocialLoginState = (): string | null => takeSocialLoginAttempt().state

export const newSocialLoginState = (): string => randomBase64Url(32)

/**
 * Whether to add PKCE to a flow of this kind, ASKED rather than assumed.
 *
 * authn forwards `X-Code-Verifier` to the token endpoint from `/oidc/login` and `/oidc/stepup`
 * unconditionally, so oidc is always safe. `/oauth/login` only forwards it from authn 0.35.1
 * (authn#85) — below that, a challenge reaches the IdP with no verifier behind it and EVERY login
 * on that provider fails.
 *
 * So the oauth arm asks the cluster's own authn what version it is, rather than carrying a
 * constant that is true-today. An IdP that does not implement PKCE ignores both parameters
 * (RFC 7636 §5), so there is no provider to exclude — only the authn route that may not be able
 * to carry the other half.
 */
export const usesPkce = async (kind: string, authnBase: string): Promise<boolean> => {
  if (kind === 'oidc') { return true }
  if (kind !== 'oauth' || authnBase === '') { return false }
  return authnForwardsOAuthVerifier(authnBase)
}

export interface SocialSignInStart {
  /** The strategy's authorization address, as /strategies served it (`extensions.authCodeURL`). Never the page's own address. */
  address: string
  /** True when the page starts this by itself (a return it had not started), not the person pressing a button. */
  automatic?: boolean
  authnBase: string
  kind: string
  /** True for the second round of a sign-in that asked for a second factor: its address is `extensions.secondFactorAuthCodeURL`. */
  secondRound?: boolean
  /** True for the second round started again, once, after the first one came back refused for a second factor (a code app may just have been set up). It implies `secondRound`. */
  repeat?: boolean
}

/**
 * THE start of a social sign-in: a new verifier and challenge where the flow carries PKCE, a new state, both
 * recorded, then the browser goes to `address`. The button and the callback page both start it here, so there
 * is one way a sign-in begins.
 *
 * Returns false when it did not start (an OIDC sign-in whose challenge this browser cannot compute): nothing
 * is recorded and the browser has not moved.
 *
 * A start by the person's own press clears the "signed out" mark; an automatic one does not, and records
 * the new state in the automatic mark, which is how its return is told from an ordinary one.
 */
export const startSocialSignIn = async ({ address, authnBase, automatic = false, kind, repeat = false, secondRound = false }: SocialSignInStart): Promise<boolean> => {
  /*
   * Drop any verifier from an earlier attempt BEFORE deciding, so the one thing that cannot
   * happen is a verifier outliving the flow it belongs to. Without this, an abandoned OIDC
   * attempt followed by an OAuth login would send that stale verifier on the OAuth callback,
   * where no challenge was ever issued, and the exchange would be refused.
   */
  localStorage.removeItem(SOCIAL_LOGIN_VERIFIER_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_AUTO_KEY)
  localStorage.removeItem(SOCIAL_LOGIN_SECOND_ROUND_KEY)

  let codeChallenge: string | null = null
  let verifier: string | null = null
  if (await usesPkce(kind, authnBase)) {
    verifier = newCodeVerifier()
    codeChallenge = await codeChallengeOf(verifier)
    // An OIDC sign-in requires the challenge: without one it is not started (the button is
    // disabled for the same reason), rather than proceeding to fail at the callback.
    if (codeChallenge === null && kind === 'oidc') { return false }
  }
  // Stash the verifier IFF the challenge will actually be sent — see socialLoginURL.
  if (codeChallenge !== null && verifier !== null) { localStorage.setItem(SOCIAL_LOGIN_VERIFIER_KEY, verifier) }

  // Replace `state` by PARSING the URL, never by cutting the string at '&state=' (see socialLoginURL). We always
  // send our own state and always record it, which is what makes the check in Auth.tsx able to key off having sent one.
  const state = newSocialLoginState()
  localStorage.setItem(SOCIAL_LOGIN_STATE_KEY, state)
  if (repeat) {
    localStorage.setItem(SOCIAL_LOGIN_SECOND_ROUND_KEY, `${state}${SECOND_ROUND_AGAIN}`)
  } else if (secondRound) {
    localStorage.setItem(SOCIAL_LOGIN_SECOND_ROUND_KEY, state)
  }
  if (automatic) {
    localStorage.setItem(SOCIAL_LOGIN_AUTO_KEY, state)
  } else {
    clearSignedOut()
  }
  window.location.href = socialLoginURL(address, state, codeChallenge)
  return true
}

type SocialLoginType = {
  method: AuthModeType
  /** Called from the click INSTEAD of leaving the page (the session dialog signs in in a window). It runs synchronously, as a window must open from the click itself. */
  onStart?: (method: AuthModeType) => void
}
const SocialLogin = ({ method, onStart }: SocialLoginType) => {
  const { t } = useTranslation()
  // BEFORE the early return below: a hook called after one runs conditionally, which React
  // forbids and eslint catches.
  const { config } = useConfigContext()

  if (!method.extensions?.authCodeURL || !method.graphics?.displayName) {
    return <></>
  }

  const authnBase = config?.api.AUTHN_API_BASE_URL ?? ''

  const onSubmit = async () => {
    if (!method.extensions?.authCodeURL) {
      return
    }
    if (onStart) {
      onStart(method)
      return
    }
    // On the sign-in page the page somebody wanted is in `?next=`; the window over a page has stashed it itself.
    if (window.location.pathname === '/login') { carryNextThroughProvider(window.location.search) }
    await startSocialSignIn({ address: method.extensions.authCodeURL, authnBase, kind: method.kind })
  }

  const oidcUnavailable = method.kind === 'oidc' && !hasWebCrypto()

  return (
    <>
      <Button
        className={styles.button}
        disabled={oidcUnavailable}
        icon={method.graphics?.icon && <FontAwesomeIcon icon={method.graphics.icon as IconProp} />}
        onClick={() => { void onSubmit() }}
        size='large'
        style={
          method.graphics?.backgroundColor && method.graphics?.textColor
            ? { backgroundColor: method.graphics.backgroundColor, color: method.graphics.textColor }
            : undefined
        }
      >
        {strategyLabel(method.graphics)}
      </Button>
      {oidcUnavailable && <Typography.Text type='secondary'>{t('app.auth.social-login.needs-secure-context')}</Typography.Text>}
    </>
  )
}

export default SocialLogin
