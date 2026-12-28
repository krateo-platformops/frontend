import { DEFAULT_LOCALE } from '../../i18n'

/** The most the schema admits for one text (helm/frontend, `agentikoNotice`); a longer one that got in by hand is cut to it. */
export const NOTICE_MAX_LENGTH = 240

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/**
 * The text of the install's chat notice (`config.agentikoNotice`, one plain text per language) that this person reads:
 * their own language, else the platform's default language when it is known, else English, else the first language present.
 * A blank or non-text value counts as missing, so a language left empty falls through instead of drawing an empty box.
 * '' when there is nothing to say, which is the usual case: the notice is off unless an install sets it.
 */
export const chooseNotice = (block: unknown, person: string, platformDefault: string | null): string => {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) { return '' }
  const record = block as Record<string, unknown>
  for (const language of [person, platformDefault, DEFAULT_LOCALE, ...Object.keys(record)]) {
    const text = language ? textOf(record[language]) : ''
    if (text) { return [...text].slice(0, NOTICE_MAX_LENGTH).join('') }
  }
  return ''
}
