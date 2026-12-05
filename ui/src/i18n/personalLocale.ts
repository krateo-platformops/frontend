import { buildCallWritePath } from '../hooks/callPath'
import { WIDGET_READ_DEADLINE_MS, withDeadline } from '../hooks/widgetRequest'
import { contentTypeOf } from '../hooks/writeContentType'
import type { TransportFetch } from '../transport/widgetTransport'

import { DEFAULT_LOCALE, type Locale } from './i18n'
import { isSupportedLocale } from './locale'

/**
 * WHICH LOCALE A PERSON SEES, decided once at sign-in, and how a person's own choice is kept.
 *
 * ORDER: the person's own choice, else the Platform's default, else English (`chooseLocale`).
 *
 * THE READ is one snowplow RESTAction, `user-locale` (portal chart; config `api.USER_LOCALE`), read AS
 * THE CALLER through `/call`, which answers the RESTAction with this in its `.status`: it returns the person's own ConfigMap's `locale` and the Platform's `portal-language`
 * `defaultLocale`, each `en`, `it` or "" (never anything else), and a `state` for the person's own read
 * that is the dashboard's, word for word (portal docs/language.md): `ready`, `disabled` (the apiserver
 * said 403 or 404: no per-person store here), `unreadable`, `anonymous`. The username rides in the
 * request only as the lookup key; the apiserver's RBAC is the authorization.
 *
 * THE WRITE is a merge PATCH of the person's own ConfigMap through snowplow `/call`, as the caller
 * (audited, last write wins), touching only `data.locale`: the dashboard's `layout.json` beside it is
 * not part of the patch. The Role the person already has on that ConfigMap names the object, not a key,
 * so nothing here widens it. `personal` is never written when `state` is not `ready`.
 */
export type PersonalState = 'ready' | 'disabled' | 'unreadable' | 'anonymous'

export interface LocaleRead {
  state: PersonalState
  /** The per-person store exists and may be written: the switcher is enabled. */
  available: boolean
  /** The person's ConfigMap, and its namespace, for the write. */
  cmName: string
  namespace: string
  /** The person's own choice, null when none. */
  personal: Locale | null
  /** The Platform's default, null when none is saved. */
  orgDefault: Locale | null
}

/** The person's choice, else the Platform's default, else English. */
export const chooseLocale = (read: Pick<LocaleRead, 'personal' | 'orgDefault'> | null): Locale =>
  read?.personal ?? read?.orgDefault ?? DEFAULT_LOCALE

const asRecord = (value: unknown): Record<string, unknown> | null =>
  ((typeof value === 'object' && value !== null && !Array.isArray(value)) ? value as Record<string, unknown> : null)

const localeOrNull = (value: unknown): Locale | null => (isSupportedLocale(value) ? value : null)

const STATES: readonly PersonalState[] = ['ready', 'disabled', 'unreadable', 'anonymous']

/**
 * The `/call` answer, read defensively. snowplow answers a RESTAction with the RESTAction itself, and the
 * filter's output is its `.status` (the same unwrap as blueprintPalette). A body without an object `status`,
 * or a status that is not the shape, is a failure, not a guess: there is no flat form to fall back to.
 */
export const parseLocaleRead = (body: unknown): LocaleRead => {
  const record = asRecord(asRecord(body)?.status)
  const state = STATES.find((candidate) => candidate === record?.state)
  if (!record || !state) {
    throw new Error('the language read answered in a shape this frontend does not understand')
  }
  return {
    available: record.available === true && state === 'ready',
    cmName: typeof record.cmName === 'string' ? record.cmName : '',
    namespace: typeof record.namespace === 'string' ? record.namespace : '',
    orgDefault: localeOrNull(record.orgDefault),
    personal: localeOrNull(record.personal),
    state,
  }
}

/** The read's `/call` URL: the configured endpoint plus the caller's username as the lookup key. */
export const localeReadUrl = (snowplowBaseUrl: string, endpoint: string, username: string): string => {
  const url = new URL(`${snowplowBaseUrl.replace(/\/+$/, '')}${endpoint}`)
  if (username) { url.searchParams.set('extras', JSON.stringify({ username })) }
  return url.toString()
}

/** One read. Throws, with a sentence, on any failure: the caller decides what a failed read means (boot: the Platform's default, logged). */
export const readLocale = (
  fetchImpl: TransportFetch,
  snowplowBaseUrl: string,
  endpoint: string,
  username: string,
): Promise<LocaleRead> => {
  // The widget path's own deadline and race (hooks/widgetRequest.ts): the read settles within
  // WIDGET_READ_DEADLINE_MS even when the transport ignores the abort signal, so the shell's gate on it
  // is never held longer than the shell's own first widget read.
  return withDeadline(async (signal) => {
    const response = await fetchImpl(localeReadUrl(snowplowBaseUrl, endpoint, username), {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) {
      throw new Error(`the language read answered ${response.status}`)
    }
    return parseLocaleRead(await response.json())
  }, undefined, WIDGET_READ_DEADLINE_MS)
}

/**
 * Keep the person's choice: a merge PATCH of `data.locale` on their own ConfigMap, through `/call`.
 * Resolves only when the apiserver accepted it; throws, with its words when it gave any, otherwise.
 * It refuses to try where the read said there is nowhere to write.
 */
export const writePersonalLocale = async (
  fetchImpl: TransportFetch,
  snowplowBaseUrl: string,
  read: Pick<LocaleRead, 'available' | 'cmName' | 'namespace'>,
  locale: Locale,
): Promise<void> => {
  if (!read.available || !read.cmName || !read.namespace) {
    throw new Error('personal settings are not enabled on this platform')
  }
  const path = buildCallWritePath({ group: '', name: read.cmName, namespace: read.namespace, resource: 'configmaps', version: 'v1' })
  const url = `${snowplowBaseUrl.replace(/\/+$/, '')}${path}`
  await withDeadline(async (signal) => {
    const response = await fetchImpl(url, {
      body: JSON.stringify({ data: { locale } }),
      headers: { Accept: 'application/json', 'Content-Type': contentTypeOf('PATCH') },
      method: 'PATCH',
      signal,
    })
    if (!response.ok) {
      let message = ''
      try {
        const said = asRecord(await response.json())?.message
        message = typeof said === 'string' ? said : ''
      } catch { /* the body is a courtesy */ }
      throw new Error(`the language was not saved (${response.status})${message ? `: ${message}` : ''}`)
    }
  }, undefined, WIDGET_READ_DEADLINE_MS)
}
