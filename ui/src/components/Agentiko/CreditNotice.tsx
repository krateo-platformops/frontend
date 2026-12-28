import { useTranslation } from '../../i18n'
import { formatTime } from '../../utils/dateFormat'

import styles from './AgentikoRail.module.css'
import type { CreditPhase, LlmCredit } from './llmCredit'

/** The words the rail uses for a credit state: the notice's title and text, and the chat input's placeholder. */
export const useCreditWords = (credit: LlmCredit, phase: CreditPhase) => {
  const { t } = useTranslation()
  const until = credit.kind === 'monthly_limit' ? credit.until : null
  const when = until ?? ''
  switch (phase) {
    case 'trial': return { placeholder: t('app.agentiko.rail.credit.placeholder.paused'), text: t('app.agentiko.rail.credit.text.trial'), title: t('app.agentiko.rail.credit.title.used-up'), tone: 'red' as const }
    case 'monthly': return {
      placeholder: t('app.agentiko.rail.credit.placeholder.monthly', { date: formatTime(when, 'date') }),
      text: t('app.agentiko.rail.credit.text.monthly', { ago: formatTime(when, 'ago'), moment: formatTime(when, 'moment') }),
      title: t('app.agentiko.rail.credit.title.monthly'),
      tone: 'orange' as const,
    }
    case 'monthly-undated': return { placeholder: t('app.agentiko.rail.credit.placeholder.paused'), text: t('app.agentiko.rail.credit.text.monthly-undated'), title: t('app.agentiko.rail.credit.title.monthly'), tone: 'orange' as const }
    case 'resumed': return { placeholder: null, text: t('app.agentiko.rail.credit.text.renewed-now', { moment: formatTime(when, 'moment') }), title: t('app.agentiko.rail.credit.title.renewed'), tone: 'blue' as const }
    case 'other': return { placeholder: t('app.agentiko.rail.credit.placeholder.paused'), text: t('app.agentiko.rail.credit.text.other'), title: t('app.agentiko.rail.credit.title.used-up'), tone: 'orange' as const }
    default: return null
  }
}

const TONE_CLASS = { blue: styles.apCreditBlue, orange: styles.apCreditOrange, red: styles.apCreditRed }

/**
 * The notice above the chat input while the tenant's LLM credit is suspended (and its quiet line once a monthly limit
 * has resumed). Nothing at all while the credit is active: indicators appear only for exceptions.
 */
export const CreditNotice = ({ words }: { words: NonNullable<ReturnType<typeof useCreditWords>> }) => (
  <div
    className={`${styles.apCredit} ${TONE_CLASS[words.tone]}`}
    data-testid='agentiko-credit-notice'
    role='status'
  >
    <span aria-hidden='true' className={styles.apCreditIc}>{words.tone === 'blue' ? '↻' : '!'}</span>
    <div>
      <b>{words.title}</b>
      {words.text}
    </div>
  </div>
)
