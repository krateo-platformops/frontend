/**
 * Credentials in a URL (frontend#429 review) — the base URL a controller calls and the URL its
 * OpenAPI document is read from. Pure.
 */
/** Query parameter names that carry a credential: an API key, a token, a secret, a password, a signature. */
import { diag, renderEnglish, type Diagnostic } from './diagnostic'

const CREDENTIAL_PARAM = /key|token|secret|passw(?:or)?d|signature/i

/**
 * Why a URL may not be used because it CARRIES A CREDENTIAL, or null. A base URL is written into
 * Chart.yaml and every `servers` entry of a chart that is committed to a repository and shown to
 * Agentiko; a spec URL is fetched and named in a chip. A credential in either — `user:pass@` or a
 * key/token/secret/password/signature query parameter — would be published with it. The sentence
 * names the parameter, never its value. Credentials belong in the Kind's Configuration Secret.
 */
export const urlCredentialDiagnostic = (raw: string): Diagnostic | null => {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.username || url.password) {
    return diag('url.userinfo')
  }
  const names = [...new Set([...url.searchParams.keys()].filter((name) => CREDENTIAL_PARAM.test(name)))]
  return names.length ? diag('url.query-credential', { names: names.join(', ') }) : null
}

/** The same, as the agent reads it. */
export const urlCredentialProblem = (raw: string): string | null => {
  const found = urlCredentialDiagnostic(raw)
  return found ? renderEnglish(found) : null
}

/** A URL as a PARAM of a diagnostic: itself, or the stand-in diagnostic when it carries a credential. */
export const shownUrlParam = (raw: unknown): string | Diagnostic => {
  const text = String(raw)
  return urlCredentialDiagnostic(text) ? diag('url.hidden') : text
}

/** A URL as a sentence may show it: itself, or a stand-in when it carries a credential. */
export const shownUrl = (raw: unknown): string => {
  const text = String(raw)
  return urlCredentialDiagnostic(text) ? renderEnglish(diag('url.hidden')) : text
}
