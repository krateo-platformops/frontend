/**
 * THE FIRST OF OUR OWN MODULES THAT DOES ANYTHING, imported by `index.tsx` right after `otel/loadTimings`.
 *
 * Everything the first page needs from the network that does not depend on the program is asked for HERE, before the rest of the
 * program (60 widgets, the router, the catalogs) is evaluated, which on a slow CPU takes about a second (measured, 4x CPU): the
 * configuration (config.json and brand.json, together, once: `context/configRead.ts`) and the tracing module, when it is wanted.
 *
 * THE TRACING MODULE is requested at the same time as the configuration, not after it: whether tracing is on is only known once the
 * configuration has answered, but the file is small and the answer is, so the usual case (tracing on) loses no round trip. An
 * installation with tracing off downloads the module and never runs it (about 34 KB gzipped, cached afterwards).
 */
import { startEarlyConfigRead } from './context/configRead'
import { CATALOG_FILES } from './i18n/catalogFiles'
import { DEFAULT_LOCALE, type NonDefaultLocale } from './i18n/locales'
import { likelyLocale } from './i18n/startHint'

export const earlyConfig = startEarlyConfigRead()

export const tracingModule = import('./otel/tracing')
// Not wanted when tracing is off, and a failed download is not an error then: the caller that wants it awaits it and handles it.
tracingModule.catch(() => undefined)

/**
 * THE CATALOG OF THE LANGUAGE THE BROWSER ASKS FOR, when it is not the default one (the default's is in the program): its file is asked for
 * here, in parallel with the configuration, and `index.tsx` mounts only when it is there, so the first paint of a visitor whose browser
 * speaks Italian is in Italian, as it was when both catalogs were in the program. The module is the same one `loadCatalog` (i18n.ts) imports, so it
 * is fetched once. A failed download is not an error here: `setLocale` asks again and reports.
 */
const likely = likelyLocale()
export const likelyCatalog: Promise<unknown> = likely === DEFAULT_LOCALE ? Promise.resolve() : CATALOG_FILES[likely as NonDefaultLocale]().catch(() => undefined)
