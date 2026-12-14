/**
 * The refused write's toast, in plain words (`plainRefusal` on a rest action).
 *
 * The default toast is the platform's own text: "403 - Forbidden" and the server's message. A person
 * cannot act on either. With `plainRefusal` the toast is ONE sentence (the action's own `errorMessage`
 * when it wrote one, else a catalog sentence by kind of refusal) and the status and the server's text sit
 * behind "Details", so they are there for whoever needs to quote them and never the main message.
 */
import { Collapse } from 'antd'
import type { ReactNode } from 'react'

import { t } from '../i18n'

import { refusalNotice, refusalTitle } from './refusalTitle'

/** Re-exported so the dispatcher takes the whole refusal surface from one place. */
export { refusalNotice }

/** The sentence for a refusal that the action did not word itself: no permission, or anything else. */
export const refusalSentence = (httpStatus: number): string =>
  (httpStatus === 401 || httpStatus === 403 ? t('app.common.actions.refused.forbidden') : t('app.common.actions.refused.generic'))

const RefusalDescription = ({ details, sentence }: { details: string; sentence: string }) => (
  <div data-testid='plain-refusal'>
    <p style={{ margin: 0 }}>{sentence}</p>
    <Collapse
      ghost
      items={[{ children: <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{details}</pre>, key: 'details', label: t('app.widgets.form.refusal.details') }]}
      size='small'
    />
  </div>
)

/**
 * What to hand `notification.error`. Not plain: the toast as it always was (`refusal`). Plain: the title
 * is a plain one, the description the sentence with the technical facts folded under "Details".
 */
export const refusalToast = (
  plain: boolean | undefined,
  httpStatus: number,
  body: { message?: string; reason?: unknown },
  scrub: (text: string) => string,
  errorMessage: string | undefined,
  refusal: { description: string; message: string },
): { description: ReactNode; message: string } => {
  if (!plain) { return refusal }
  const server = scrub(typeof body.message === 'string' ? body.message : '')

  return {
    description: <RefusalDescription details={[refusalTitle(httpStatus, body), server].filter(Boolean).join('\n')} sentence={errorMessage ? refusal.description : refusalSentence(httpStatus)} />,
    message: t('app.common.actions.refused.title'),
  }
}
