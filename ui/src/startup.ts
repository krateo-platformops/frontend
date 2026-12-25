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

export const earlyConfig = startEarlyConfigRead()

export const tracingModule = import('./otel/tracing')
// Not wanted when tracing is off, and a failed download is not an error then: the caller that wants it awaits it and handles it.
tracingModule.catch(() => undefined)
