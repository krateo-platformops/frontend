/**
 * The refused write's toast, in plain words.
 *
 * The platform's own text, "403 - Forbidden" and the server's message, is not something a person can act
 * on. The toast is ONE sentence (the action's own `errorMessage` when it wrote one, else a catalog
 * sentence by kind of refusal) and the status and the server's text sit behind "Details", so they are
 * there for whoever needs to quote them and never the main message.
 */
import { Collapse } from 'antd'
import type { ReactNode } from 'react'

import { t } from '../i18n'

import { type RefusalAnswer, refusalKind, refusalNotice, refusalTitle } from './refusalTitle'

/** Re-exported so the dispatcher takes the whole refusal surface from one place. */
export { refusalNotice }

/**
 * What the refused write was aimed at, when the dispatcher knows it (the confirm's blast radius): the
 * resource as the apiserver names it (`deployments`), its namespace ('' for a cluster-scoped one) and the verb.
 */
export interface RefusalTarget {
  namespace?: string | undefined
  resource?: string | undefined
  verb?: string | undefined
}

/**
 * The sentence for a refusal that the action did not word itself, by what happened (refusalTitle.ts `refusalKind`). A
 * permission refusal names what was refused when the target is known ("You do not have permission to change
 * deployments in krateo-system."); without a resource it is the generic sentence it always was.
 */
export const refusalSentence = (httpStatus: number, target?: RefusalTarget, body: RefusalAnswer = {}, inSet = false): string => {
  const kind = refusalKind(httpStatus, body, target?.verb)
  // Inside a set's sentence what was changed is said after it, by the set.
  if (kind === 'not-accepted') { return t(inSet ? 'app.common.actions.refused.not-accepted-step' : 'app.common.actions.refused.not-accepted') }
  if (kind === 'not-found') { return t('app.common.actions.refused.not-found') }
  if (kind === 'name-taken') { return t('app.common.actions.refused.name-taken') }
  if (kind === 'changed') { return t('app.common.actions.refused.changed') }
  if (kind !== 'forbidden') { return t('app.common.actions.refused.generic') }
  const resource = target?.resource?.trim()
  if (!resource) { return t('app.common.actions.refused.forbidden') }
  const namespace = target?.namespace?.trim() ?? ''

  return t('app.common.actions.refused.forbidden-target', { hasNamespace: namespace ? 'yes' : 'no', namespace, resource, verb: target?.verb?.toUpperCase() ?? '' })
}

/**
 * "Details": what the action says the person can do about it (`errorDetails`), in plain words, then the
 * status and the server's text for whoever needs to quote them.
 */
const RefusalDescription = ({ details, help, sentence }: { details: string; help?: string; sentence: string }) => (
  <div data-testid='plain-refusal'>
    <p style={{ margin: 0 }}>{sentence}</p>
    <Collapse
      ghost
      items={[{
        children: (
          <>
            {help ? <p data-testid='plain-refusal-help' style={{ margin: '0 0 var(--spacing-sm)', whiteSpace: 'pre-wrap' }}>{help}</p> : null}
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{details}</pre>
          </>
        ),
        key: 'details',
        label: t('app.widgets.form.refusal.details'),
      }]}
      size='small'
    />
  </div>
)

/**
 * What to hand `notification.error`: a plain title, and the sentence with the technical facts folded
 * under "Details".
 */
export const refusalToast = (
  httpStatus: number,
  body: RefusalAnswer & { message?: string },
  scrub: (text: string) => string,
  errorMessage: string | undefined,
  refusal: { description: string; message: string },
  target?: RefusalTarget,
  help?: string,
): { description: ReactNode; message: string } => {
  const server = scrub(typeof body.message === 'string' ? body.message : '')

  return {
    description: <RefusalDescription details={[refusalTitle(httpStatus, body), server].filter(Boolean).join('\n')} help={help?.trim() || undefined} sentence={errorMessage ? refusal.description : refusalSentence(httpStatus, target, body)} />,
    message: t('app.common.actions.refused.title'),
  }
}

/**
 * The toast description of ONE failed write of a set that has words of its own: the sentence, and behind
 * "Details" the author's help first, then the status and the server's text. Without help it is the sentence alone,
 * as it always was.
 */
export const refusalSetDescription = (
  sentence: string,
  help: string | undefined,
  httpStatus: number,
  body: { message?: string; reason?: unknown },
  scrub: (text: string) => string,
): ReactNode => {
  if (!help?.trim()) { return sentence }
  const server = scrub(typeof body.message === 'string' ? body.message : '')

  return <RefusalDescription details={[refusalTitle(httpStatus, body), server].filter(Boolean).join('\n')} help={help.trim()} sentence={sentence} />
}

/**
 * A sentence of the portal's own about ONE failed write of a set, with the server's text behind "Details" (after the help,
 * when the write has some). `message` comes already scrubbed (the write's result).
 */
export const refusalWithDetails = (sentence: string, help: string | undefined, httpStatus: number, body: { message?: string; reason?: unknown }): ReactNode =>
  <RefusalDescription details={[refusalTitle(httpStatus, body), body.message ?? ''].filter(Boolean).join('\n')} help={help?.trim() || undefined} sentence={sentence} />
