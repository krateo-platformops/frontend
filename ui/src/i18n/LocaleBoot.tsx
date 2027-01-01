import { type ReactNode, useEffect, useSyncExternalStore } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { StartLoading } from '../startPages/StartLoading'
import { useWidgetTransport } from '../transport/widgetTransport'
import { signedInPerson } from '../utils/signInSession'

import { getLocale, setLocale } from './locale'
import styles from './LocaleBoot.module.css'
import { chooseLocale, type LocaleRead, readLocale } from './personalLocale'

/**
 * THE LANGUAGE AT SIGN-IN: the shell's first paint WAITS for it.
 *
 * ORDER: the person's choice, else the Platform's default, else English. One read (`user-locale`, see
 * ./personalLocale), made AS THE PERSON, started when the shell mounts, ALONGSIDE the shell's first
 * widget fetch: the children are mounted at once (so their requests are already in flight) but are
 * not shown until the read has settled and `setLocale` has run. So there is no flash of another
 * language, and no cache of the language in the browser to be wrong about it.
 *
 * WHAT THE PERSON SEES WHILE IT WAITS is the app's own boot indicator, the one AppInitializer (App.tsx)
 * shows before the shell exists (startPages/StartLoading), over the hidden shell. Its text is in the
 * browser's language, the best guess until the read has answered.
 *
 * A FAILED READ is not fatal and not silent: nothing is known (the Platform's default comes from the
 * same read), so the shell shows in English and the error is logged. The switcher is then disabled
 * (there is no store to write). A read that hangs gives up at the widget path's own deadline and race
 * (WIDGET_READ_DEADLINE_MS, hooks/widgetRequest.ts), so it never holds the shell longer than the
 * shell's first widget read, even when the transport ignores the abort signal.
 *
 * ONCE PER SIGN-IN, not per mount: a remount with the same person (the shell remounts) shows at once
 * and puts that person's language back in force (a step-up trip through /auth, outside the shell, follows the
 * browser's), and a different person signing in reads again. The routes outside the shell (sign-in, public pages) never reach this: they follow the browser's language (./browserLocale).
 */
export type BootStatus = 'pending' | 'ready'

export interface LocaleBootState {
  status: BootStatus
  /** The person the read is for. */
  identity: string | null
  /** What the read answered; null while pending, when the read failed, or where the install configures none. */
  read: LocaleRead | null
}

const INITIAL: LocaleBootState = { identity: null, read: null, status: 'pending' }
let state: LocaleBootState = INITIAL
const listeners = new Set<() => void>()
const publish = (next: LocaleBootState) => {
  state = next
  listeners.forEach((listener) => { listener() })
}

export const subscribeLocaleBoot = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const getLocaleBootState = (): LocaleBootState => state
export const useLocaleBootState = (): LocaleBootState => useSyncExternalStore(subscribeLocaleBoot, getLocaleBootState, getLocaleBootState)

/** Record a read that changed (the switcher wrote a choice): what the next menu opening shows. */
export const noteLocaleChosen = (locale: LocaleRead['personal']): void => {
  if (state.read) { publish({ ...state, read: { ...state.read, personal: locale } }) }
}

/** Forget the boot: for tests, and a sign-out that keeps the page. */
export const resetLocaleBoot = (): void => { publish(INITIAL) }

/** The read in flight, one per person, so a remount joins it rather than reading again. */
let inFlight: { identity: string | null; done: Promise<void> } | null = null

export interface BootInput {
  fetchImpl: Parameters<typeof readLocale>[0]
  snowplowBaseUrl: string | undefined
  endpoint: string | undefined
  /** The account name, '' for a sign-in without one, null when nobody is signed in. */
  username: string | null
}

/**
 * Run the boot for a person: read, choose, apply. Never throws; always ends `ready`.
 * Exported for the tests, and for the order: read failure -> default -> English.
 */
export const bootLocale = (input: BootInput): Promise<void> => {
  const identity = input.username
  if (inFlight?.identity === identity) { return inFlight.done }
  if (state.status === 'ready' && state.identity === identity) {
    // Read already, so not read again: but the page may have been left and come back (a step-up trip through
    // /auth, which follows the browser's language), so the language this person chose is put back in force.
    const chosen = chooseLocale(state.read)
    return chosen === getLocale() ? Promise.resolve() : setLocale(chosen).catch((error: unknown) => {
      console.error('language: could not apply the language, so the page stays as it is:', error)
    })
  }
  publish({ identity, read: null, status: 'pending' })
  const done = (async () => {
    let read: LocaleRead | null = null
    // Only for somebody signed in: the read needs a sign-in, and with nobody there is no choice of theirs to read. A sign-in without an
    // account name has no choice of its own either, but the Platform's default comes from the same read.
    if (input.snowplowBaseUrl && input.endpoint && identity !== null) {
      try {
        read = await readLocale(input.fetchImpl, input.snowplowBaseUrl, input.endpoint, identity)
      } catch (error) {
        console.error('language: the read failed, so the Platform default (or English) applies and the switcher is off:', error)
      }
    }
    try {
      const chosen = chooseLocale(read)
      if (chosen !== getLocale()) { await setLocale(chosen) }
    } catch (error) {
      console.error('language: could not apply the language, so the page stays as it is:', error)
    }
    publish({ identity, read, status: 'ready' })
  })().finally(() => { if (inFlight?.identity === identity) { inFlight = null } })
  inFlight = { done, identity }
  return done
}

/**
 * Starts the boot and holds the first paint. Everything below it is mounted from the start, hidden and
 * inert until the language is known.
 */
export const LocaleBoot = ({ children }: { children: ReactNode }) => {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const username = signedInPerson()
  const boot = useLocaleBootState()

  useEffect(() => {
    void bootLocale({
      endpoint: config?.api.USER_LOCALE,
      fetchImpl: transport.fetch,
      snowplowBaseUrl: config?.api.SNOWPLOW_API_BASE_URL,
      username,
    })
  }, [config, transport, username])

  const waiting = boot.status !== 'ready' || boot.identity !== username
  return (
    <>
      {waiting ? <div className={styles.loading} data-testid='locale-boot-loading'><StartLoading /></div> : null}
      <div className={styles.shell} inert={waiting || undefined} style={waiting ? { visibility: 'hidden' } : undefined}>{children}</div>
    </>
  )
}
