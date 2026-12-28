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

const readConfigJson = async (): Promise<Config> => {
  const configFile = await fetch(configPath(), { cache: 'no-store' })
  if (!configFile.ok) {
    throw new Error(`Failed to fetch config: ${configFile.statusText}`)
  }

  return (await configFile.json()) as Config
}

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

/** Both files at once. Never throws for brand.json (it is optional: a 404 is the default look). */
export const readConfig = (): ConfigRead => {
  const configJson = readConfigJson()
  configJson.then((config) => { known = config }).catch(() => undefined)
  const brandRead = fetchSavedBrand()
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
