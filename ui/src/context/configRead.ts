/**
 * THE START-UP READ of `/config/config.json` and `/config/brand.json`: made ONCE, both at the same time, and shared.
 *
 * It used to be made twice and one after the other: `index.tsx` fetched config.json to learn whether tracing is on, and then
 * `ConfigProvider` fetched config.json again and, only after it answered, brand.json. Measured on frontend 532aab174 (50 Mbit/s,
 * 40 ms, 4x CPU) that was 0.3 s of the way to the first read of the page, three round trips in a row where one is needed.
 *
 * NOW: `startup.ts` starts this at the first line of our own code, before the rest of the program is evaluated, so the answers travel
 * while the browser is still busy. `index.tsx` waits for `configJson` only (tracing needs nothing else); the provider takes `full`
 * (the config with the saved brand merged in) the first time it asks, through `fetchConfig`. Every later ask (a refetch, a remount)
 * reads again: the file is `no-store` and may have changed.
 *
 * No import of the app here (types only), so this can run before anything else does.
 */
import { fetchSavedBrand } from './brandJson'
import type { Config } from './ConfigContext'

export interface ConfigRead {
  /** config.json alone, as it came. */
  configJson: Promise<Config>
  /** config.json with the saved brand over it, key by key; brand.json absent or unreadable leaves config.json as it came. */
  full: Promise<Config>
}

const configPath = (): string => {
  const configName = import.meta.env.VITE_CONFIG_NAME
  return import.meta.env.DEV && configName ? `/config/config.${configName}.json` : '/config/config.json'
}

/**
 * How long a file of the start-up read may take. Without a limit a server that takes the connection and never answers left the portal waiting
 * for as long as the browser does, with nothing to press. The same 30 s as the sign-in reads (utils/signInLimit, which this file cannot
 * import: it runs before the program): the two files are small, so an answer that is not there by then is not on its way. Nothing is asked
 * again by itself: the page that says so has the button (startPages/SettingsUnreadable).
 */
export const CONFIG_LIMIT_MS = 30_000

/** `run`, given up after the limit: aborted, and rejected whether or not it heeds the signal. */
const withinLimit = <T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> => new Promise<T>((resolve, reject) => {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort()
    reject(new Error('Failed to fetch config: no answer in time'))
  }, CONFIG_LIMIT_MS)
  run(controller.signal).then(resolve, reject).finally(() => { clearTimeout(timer) })
})

/** Settings are an object that says where the services are. A page answered in their place, or `{}`, is not, and nothing can run on it. */
const isConfig = (answer: unknown): answer is Config => {
  const api = (answer as { api?: unknown } | null)?.api
  return typeof api === 'object' && api !== null
}

const readConfigJson = (): Promise<Config> => withinLimit(async (signal) => {
  const configFile = await fetch(configPath(), { cache: 'no-store', signal })
  if (!configFile.ok) {
    throw new Error(`Failed to fetch config: ${configFile.statusText}`)
  }
  const answer: unknown = await configFile.json()
  if (!isConfig(answer)) { throw new Error('Failed to fetch config: the answer holds no settings') }

  return answer
})

/** The config of the last read that answered. */
let known: Config | undefined

/**
 * Where authn is, for whoever cannot ask the React context (utils/logout): from the last config read, else from a read of
 * its own that waits at most `limitMs`. Null when it cannot be told.
 */
export const authnBaseNow = async (limitMs: number): Promise<string | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const config = known ?? await Promise.race([
      readConfigJson(),
      new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { reject(new Error('config read timed out')) }, limitMs) }),
    ])
    const address: unknown = config.api?.AUTHN_API_BASE_URL
    return typeof address === 'string' && address ? address : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Both files at once. Never throws for brand.json (it is optional: a 404, or no answer in time, is the default look). */
export const readConfig = (): ConfigRead => {
  const configJson = readConfigJson()
  configJson.then((config) => { known = config }).catch(() => undefined)
  const brandRead = withinLimit(() => fetchSavedBrand()).catch(() => undefined)
  const full = Promise.all([configJson, brandRead]).then(([config, brand]) => (
    brand ? { ...config, brand, login: { ...config.login, ...brand } } : config
  ))
  // A failure is reported to whoever awaits `full` (the provider) or `configJson` (tracing); neither must also raise an unhandled rejection.
  configJson.catch(() => undefined)
  full.catch(() => undefined)

  return { configJson, full }
}

let early: ConfigRead | undefined

/** Start the read now (the first call), and hand the same read back after. */
export const startEarlyConfigRead = (): ConfigRead => {
  early ??= readConfig()

  return early
}

/** The early read, once: whoever takes it owns it, and the next ask reads again. */
export const takeEarlyConfigRead = (): ConfigRead | undefined => {
  const taken = early
  early = undefined

  return taken
}
