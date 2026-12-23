import dayjs from 'dayjs'

import { getLocale, t } from '../../i18n'
import { mayWritePersonalData } from '../../utils/signInSession'

/**
 * Returns a shallow copy of a flat object where Dayjs values are converted to ISO
 * strings (form-control values like DatePicker are Dayjs; they must be serialized).
 */
export const convertDayjsToISOString = (values: Record<string, unknown>) => {
  const result: Record<string, unknown> = {}

  Object.entries(values).forEach(([key, value]) => {
    result[key] = dayjs.isDayjs(value) ? value.toISOString() : value
  })

  return result
}

/** localStorage key prefix for client-side form drafts: a half-finished form lives only in this browser. */
export const DRAFT_STORAGE_PREFIX = 'K_draft__'
/** Beside each draft, the moment it was kept (ms since the epoch), so the person is told which one came back. */
export const DRAFT_TIME_PREFIX = 'K_draft_at__'

export interface StoredDraft {
  /** When it was kept; absent for a draft kept before the time was recorded. */
  savedAt: number | undefined
  values: Record<string, unknown>
}

export const readDraft = (owner: string | undefined): StoredDraft => {
  if (!owner) { return { savedAt: undefined, values: {} } }
  try {
    const raw = localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${owner}`)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    const values = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    const at = Number(localStorage.getItem(`${DRAFT_TIME_PREFIX}${owner}`))
    return { savedAt: Number.isFinite(at) && at > 0 ? at : undefined, values }
  } catch {
    return { savedAt: undefined, values: {} }
  }
}

/** Keeps the draft; false when the browser's storage refused it. */
export const writeDraft = (owner: string, values: Record<string, unknown>, now: number): boolean => {
  if (!mayWritePersonalData()) { return false }
  try {
    localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${owner}`, JSON.stringify(values))
    localStorage.setItem(`${DRAFT_TIME_PREFIX}${owner}`, String(now))
    return true
  } catch {
    return false
  }
}

export const removeDraft = (owner: string): void => {
  // A tab that belongs to the earlier person must not delete the draft the new person kept under the same name.
  if (!mayWritePersonalData()) { return }
  try {
    localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${owner}`)
    localStorage.removeItem(`${DRAFT_TIME_PREFIX}${owner}`)
  } catch {
    // storage unavailable: there is nothing kept to remove
  }
}

const sameDay = (first: Date, second: Date): boolean => first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth() && first.getDate() === second.getDate()

/** "09:12" in the person's language. */
export const draftClock = (at: number): string => new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(at)

/** "today, 09:12", or "5 Dec, 09:12" for another day. */
export const draftWhen = (at: number, now: number = Date.now()): string => {
  const time = draftClock(at)
  if (sameDay(new Date(at), new Date(now))) { return t('app.widgets.form.draft.when-today', { time }) }
  return t('app.widgets.form.draft.when-date', { date: new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short' }).format(at), time })
}

const blank = (value: unknown): boolean => value === undefined || value === null || value === ''

const same = (left: unknown, right: unknown): boolean => {
  if (blank(left) && blank(right)) { return true }
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}

/**
 * How many of the form's values differ from the snapshot it is measured against (what it opened with,
 * or what was last kept or sent). Counted by top-level field; empty is empty whatever it is spelled
 * (nothing, null, ""); a key starting `__` is the form's own plumbing, not a value.
 */
export const changedValues = (current: Record<string, unknown>, baseline: Record<string, unknown> | null): number => {
  if (!baseline) { return 0 }
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)].filter((key) => !key.startsWith('__')))
  return [...keys].filter((key) => !same(current[key], baseline[key])).length
}

/** What the form creates or saves, said by its own name field. */
export const nameOf = (values: Record<string, unknown>): string | undefined => {
  const meta = values.metadata as { name?: unknown } | undefined
  const found = [values.name, meta?.name].find((candidate) => typeof candidate === 'string' && candidate.trim() !== '')
  return typeof found === 'string' ? found.trim() : undefined
}
