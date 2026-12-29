import type { ActionFailure } from '../../hooks/actionFailure'
import { t } from '../../i18n'

/** What a failed submit says, in the words of the person at the form. */
export interface FailureText {
  /** the sentence saying what to do (the "Your values are kept." line is added by the Alert) */
  advice: string
  /** the label of the collapsed raw response */
  detailsLabel: string
  /** what the action's `errorDetails` says the person can do about it; the first thing behind the response */
  help?: string
  /** the server's own text, as it came */
  raw: string
  /** whether trying again is the thing to do (not for a refusal of permission) */
  retry: boolean
  title: string
  /** `info` for a save that had nothing to send; absent = an error */
  tone?: 'info'
  /** false when the advice already says the values are kept */
  says?: 'kept'
}

const VERBS = new Set(['create', 'update', 'patch', 'delete'])

/**
 * The resource and namespace a 403 names. The apiserver's message is `User "x" cannot create resource
 * "postgresclusters" in API group "g" in the namespace "team-payments"`: when it has that shape the
 * title can say what was refused and where. Anything else is not guessed at.
 */
export const forbiddenTarget = (message: string): { namespace: string; plural: string; verb: string } | null => {
  const found = /cannot (\w+) resource "([^"]+)"(?: in API group "[^"]*")? in the namespace "([^"]+)"/.exec(message)
  return found && VERBS.has(found[1]) ? { namespace: found[3], plural: found[2], verb: found[1] } : null
}

const WORDS = {
  conflict: { title: 'app.widgets.form.failure.conflict.title', what: 'app.widgets.form.failure.conflict.what' },
  notFound: { title: 'app.widgets.form.failure.not-found.title', what: 'app.widgets.form.failure.not-found.what' },
  other: { title: 'app.widgets.form.failure.other.title', what: 'app.widgets.form.failure.other.what' },
  server: { title: 'app.widgets.form.failure.server.title', what: 'app.widgets.form.failure.server.what' },
} as const

/** The title, advice and raw response of a failed submit, by status. */
export const failureText = (failure: ActionFailure): FailureText => {
  if (failure.kind === 'network') {
    return {
      advice: t(failure.timeout ? 'app.widgets.form.failure.timeout.what' : 'app.widgets.form.failure.network.what'),
      detailsLabel: t('app.widgets.form.failure.details', { reason: failure.reason }),
      raw: failure.message,
      retry: true,
      title: t(failure.timeout ? 'app.widgets.form.failure.timeout.title' : 'app.widgets.form.failure.network.title'),
    }
  }
  if (failure.kind === 'nothing') {
    return { advice: t('app.widgets.form.failure.nothing.what'), detailsLabel: '', raw: '', retry: false, says: 'kept', title: t('app.widgets.form.failure.nothing.title'), tone: 'info' }
  }
  if (failure.kind === 'signed-out') {
    return { advice: t('app.common.actions.session-ended'), detailsLabel: '', raw: '', retry: false, title: t('app.auth.session-ended.title'), tone: 'info' }
  }
  if (failure.kind === 'unconfirmed') {
    // The write went through; only its confirmation did not come. Sending it again could make it twice, so there is no "try again" and nothing to quote.
    const advice = failure.unread ? t('app.widgets.form.failure.event.unread') : failure.note ?? t('app.widgets.form.failure.event.what', { seconds: failure.seconds })
    return { advice, detailsLabel: '', raw: '', retry: false, says: 'kept', title: t('app.widgets.form.failure.event.title'), tone: 'info' }
  }
  if (failure.kind === 'changed-elsewhere') {
    // The sentence names the field a person changed and, for one short value, what it is now. It never names a gendered or counted word of its own.
    const [first] = failure.fields
    const list = failure.fields.map((each) => each.field).join(', ')
    const advice = failure.fields.length === 1 && failure.more === 0
      ? t(first.value === undefined ? 'app.widgets.form.failure.changed.one' : 'app.widgets.form.failure.changed.one-value', { field: first.field, value: first.value })
      : t('app.widgets.form.failure.changed.many', { fields: failure.more > 0 ? `${list} ${t('app.widgets.form.failure.changed.more', { count: failure.more })}` : list })
    return { advice, detailsLabel: '', raw: '', retry: false, says: 'kept', title: t('app.widgets.form.failure.changed.title') }
  }
  if (failure.kind === 'unsent') {
    // Said in the form, where a refused write is shown, and kept there until the next attempt. Nothing was sent, and trying again
    // changes nothing: it is how the form is set up, so no "try again" line and no advice of its own.
    return {
      advice: '',
      detailsLabel: t('app.widgets.form.failure.details', { reason: failure.reason }),
      raw: failure.message,
      retry: false,
      title: t('app.common.actions.secret-refused'),
    }
  }
  const { help, message, note, reason, status } = failure
  const detailsLabel = t('app.widgets.form.failure.response', { reason, status })
  const raw = message || reason
  if (failure.notAccepted) {
    // Sending the same again changes nothing. The sentence points at "Details", so the response goes under that word.
    // A service's refusal (`saysWhenToRetry` marks it) comes with its sentence as `note`, and no words of the service to point at.
    const title = t(failure.saysWhenToRetry ? 'app.common.actions.refused.title' : 'app.widgets.form.failure.other.title')
    return { advice: note || t('app.common.actions.refused.not-accepted-titled'), detailsLabel: t('app.widgets.form.failure.details', { reason }), help, raw, retry: false, title }
  }
  if (status === 403) {
    const target = forbiddenTarget(message)
    return {
      advice: t('app.widgets.form.failure.forbidden.what'),
      detailsLabel,
      help,
      raw,
      retry: false,
      title: target
        ? t('app.widgets.form.failure.forbidden.title-in', target)
        : t('app.widgets.form.failure.forbidden.title'),
    }
  }
  let words: (typeof WORDS)[keyof typeof WORDS] = WORDS.other
  if (status === 404) { words = WORDS.notFound }
  if (status === 409) { words = WORDS.conflict }
  if (status >= 500) { words = WORDS.server }
  return {
    // The action's own words (`errorMessage`) replace the generic advice, never the title.
    advice: note || t(words.what),
    detailsLabel,
    help,
    raw,
    retry: true,
    title: t(words.title),
  }
}
