import type { AuthModeType } from '../pages/Login/Login.types'

/**
 * The request a username and password sign-in sends to authn, one place for the sign-in page and the resume window.
 *
 * The two strategies are two different calls (authn's OpenAPI document; utils/authnCalls.test.ts holds them to it):
 *   basic  GET /basic/login with a Basic header. authn compares the header's bytes with the stored ones and announces
 *          charset="UTF-8", so the pair is encoded as UTF-8 (`btoa` alone sends "è" as another byte and throws on "€"). The
 *          first colon of the pair ends the username, so a username with one cannot be sent.
 *   ldap   POST /ldap/login?name=<LDAPConfig> with the pair as a JSON body. It reads no header.
 *
 * What was typed is sent as typed: not trimmed, not normalised. The password is never part of the address.
 */
export type Credentials = { password: string; username: string }

export type CredentialRequest = { init: { body?: string; headers: Record<string, string>; method: 'GET' | 'POST' }; url: string }

export type CredentialRequestResult =
  | { ok: true; request: CredentialRequest }
  | { ok: false; reason: 'ColonInUsername' }

const base64OfUtf8 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)))

export const credentialRequestOf = (method: AuthModeType, url: string, { password, username }: Credentials): CredentialRequestResult => {
  if (method.kind === 'ldap') {
    return { ok: true, request: { init: { body: JSON.stringify({ password, username }), headers: { 'Content-Type': 'application/json' }, method: 'POST' }, url } }
  }
  if (username.includes(':')) {
    return { ok: false, reason: 'ColonInUsername' }
  }
  return { ok: true, request: { init: { headers: { Authorization: `Basic ${base64OfUtf8(`${username}:${password}`)}` }, method: 'GET' }, url } }
}
