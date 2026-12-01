import type en from '../../i18n/en.json'
import { resolveMessage } from '../../i18n/resolve'

/**
 * A DIAGNOSTIC: what the ControllerBuilder's logic layer says about a controller, as data.
 *
 * Every refusal, lint line, candidate reason and validation warning in this directory used to be a
 * sentence assembled in place. The same modules feed two readers: the person looking at the
 * inspector, who reads in their own language, and the agent, who reads the sentence as a tool
 * result. A sentence cannot serve both. A `{ code, params }` can: the code is a stable identifier
 * (`auth.no-credentials`), the params are typed values, never pre-formatted text.
 *
 *   renderEnglish    the agent's reading. ICU-formatted from the English catalog and never the
 *                    viewer's locale, so what the agent is told does not move with a language switch.
 *   renderDiagnostic the person's reading, through the catalog in force.
 *
 * Both read the SAME message (`app.controller.diag.<code>` in en.json), so there is one text per
 * code, and a test holds the English of each against the sentence the code replaced.
 *
 * Callers branch on `code`, never on rendered text: that is what lets a translation exist at all.
 */
type Prefixed<K> = K extends `app.controller.diag.${infer Code}` ? Code : never

/** Every code the catalog defines, so a code that has no message does not compile. */
export type DiagnosticCode = Prefixed<keyof typeof en>

/** A list is rendered item by item and joined with ", " — a list of names, or of URLs some of which are diagnostics. */
export type DiagnosticParam = string | number | boolean | Diagnostic | undefined | readonly (string | Diagnostic)[]

export interface Diagnostic {
  readonly code: DiagnosticCode
  readonly params: Readonly<Record<string, DiagnosticParam>>
}

export const diag = (code: DiagnosticCode, params: Record<string, DiagnosticParam> = {}): Diagnostic => ({ code, params })

/** A sentence from a module that has not been structured yet, carried whole. */
export const verbatim = (text: string): Diagnostic => diag('verbatim', { text })

const isDiagnostic = (value: unknown): value is Diagnostic =>
  typeof value === 'object' && value !== null && 'code' in value && 'params' in value

const flattenOne = (value: DiagnosticParam, render: (entry: Diagnostic) => string): string | number | boolean | undefined => {
  if (Array.isArray(value)) { return (value as readonly (string | Diagnostic)[]).map((item) => (isDiagnostic(item) ? render(item) : item)).join(', ') }
  return isDiagnostic(value) ? render(value) : (value as string | number | boolean | undefined)
}

/** A diagnostic inside another's params is rendered first, in the same language. */
const flatten = (params: Diagnostic['params'], render: (entry: Diagnostic) => string): Record<string, string | number | boolean | undefined> =>
  Object.fromEntries(Object.entries(params).map(([name, value]) => [name, flattenOne(value, render)]))

export const renderEnglish = (entry: Diagnostic): string =>
  resolveMessage(`app.controller.diag.${entry.code}`, { locale: 'en', params: flatten(entry.params, renderEnglish) })

export const renderDiagnostic = (entry: Diagnostic): string =>
  resolveMessage(`app.controller.diag.${entry.code}`, { params: flatten(entry.params, renderDiagnostic) })

export const renderEnglishAll = (entries: readonly Diagnostic[]): string[] => entries.map(renderEnglish)

/**
 * Every diagnostic inside a value, rendered English — the value's own shape kept. For reading a
 * structure that mixes plain data with diagnostics (a mapping, a plan) the way the agent reads it.
 */
export const englishOf = <T>(value: T): unknown => {
  if (isDiagnostic(value)) { return renderEnglish(value) }
  if (Array.isArray(value)) { return value.map(englishOf) }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, englishOf(entry)]))
  }
  return value
}
