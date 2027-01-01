export type LoginFormType = {
  username: string
  password: string
}

export type FormType = 'basic' | 'ldap'

export type AuthResponseType = {
  accessToken: string
  user: {
    displayName: string
    username: string
    avatarURL: string
  } | null
  groups: string[]
  /**
   * How the person signed in, in the terms of `GET /strategies` (authn 0.35.4+): `kind` and, for a
   * strategy a CR configures, `name`. What of the response is kept as `K_user` is listed in
   * utils/storedSignIn; this is kept with the session, a step-up reads it to find the OIDC strategy the person came in by.
   */
  strategy?: { kind: string; name?: string }
  data: {
    apiVersion: string
    clusters: {
      cluster: {
        'certificate-authority-data': string
        server: string
      }
      name: string
    }[]
    contexts: {
      context: {
        cluster: string
        user: string
      }
      name: string
    }[]
    'current-context': string
    kind: string
    users: {
      user: {
        'client-certificate-data': string
        'client-key-data': string
      }
      name: string
    }[]
  } | null
  /** When the person signed in the time before (RFC 3339). */
  previousLogin?: string
}

export type AuthModeType = {
  extensions?: {
    authCodeURL: string
    redirectURL: string
    /**
     * Only on a strategy that can prove a second factor (authn#255): the complete authorization request for the second round.
     * Never built by the portal; its absence also says which strategies cannot be offered when a sign-in method is not allowed.
     */
    secondFactorAuthCodeURL?: string
    /** OIDC only, and only when the config enables step-up: the complete step-up authorization request. */
    stepUpAuthCodeURL?: string
    /** Where to POST the step-up code (authn `/oidc/stepup`). */
    stepUpPath?: string
    /** The request's `acr_values`, space-separated. */
    stepUpAcrValues?: string
    /** The request's `max_age`, in seconds, as a string. */
    stepUpMaxAge?: string
    /** OIDC only: the provider's end-session endpoint (provisional name; see utils/logout.ts). */
    endSessionURL?: string
    /** OIDC only: the client_id the end-session request names. */
    clientID?: string
  }
  name: string
  kind: string
  path: string
  graphics?: {
    icon: string
    /** The literal label, and the fallback when `displayNameKey` has no catalog entry. */
    displayName: string
    /** Optional catalog key authn passes through from the config (authn: only when set); resolved by strategyLabel. */
    displayNameKey?: string
    /** Optional values for the message `displayNameKey` names (`{"name": "Corp"}` for "Sign in with {name}"). A value the message needs and does not get shows `displayName`. */
    displayNameParams?: Record<string, string>
    textColor: string
    backgroundColor: string
  }
}

export type AuthRequestType = {
  name: string
  code: string
  url: string
  /**
   * The PKCE verifier for this flow, when the authorization request carried a challenge. Absent for
   * a flow that sent none — it must then NOT be sent, because a verifier without a challenge is
   * itself refused (RFC 7636 §4.6).
   */
  codeVerifier?: string
}

/**
 * A failed credential sign-in, shown inline in the form that was submitted: an antd error Alert
 * above its button. It replaces the toast the page used to raise, which sat in a corner away from
 * the fields it was about and was gone before a screen reader user had found it.
 */
export type LoginFormAlert = {
  /** The /strategies entry whose form was submitted. Only that form shows the alert. */
  method: AuthModeType
  /** Bumped on every failure, so a second identical failure still clears and refocuses. */
  attempt: number
  title: string
  text: string
  /** The sign-in service was busy: the password is cleared, and the form's button says "Try again", locked until `retryAt` when there is one. */
  busy?: boolean
  retryAt?: number
  /** A warning, not an error: the person did nothing wrong (a session another device just ended, a busy service). */
  warning?: boolean
  /** authn refused the credentials: clear the password and put the cursor back in it. */
  retype: boolean
}
