/**
 * "Certification readiness" — what the chart in the draft will be checked for once it is onboarded,
 * drawn in the inspector column while the author builds it. ADVICE, never a gate: Publish stays what
 * it was. The model is chartReadiness (pure); this only says it.
 *
 * A row the builder cannot check yet says so ("Not checked here") with a neutral mark. It is never
 * drawn as met or as failed: a pass or a failure the builder cannot back would be a false claim.
 */
import { CheckOutlined, CloseOutlined, MinusOutlined } from '@ant-design/icons'
import { Button } from 'antd'

import { type AppMessageKey, t } from '../../i18n'

import styles from './BlueprintBuilder.module.css'
import type { ReadinessCriterion, ReadinessRow, ReadinessState } from './chartReadiness'

/** The title of each criterion, and the sentence of each (criterion, variant) — keys held in a table so each is used. */
const TITLES: Record<ReadinessCriterion, AppMessageKey> = {
  contract: 'app.blueprint.readiness.contract.title',
  outcome: 'app.blueprint.readiness.outcome.title',
  prerequisites: 'app.blueprint.readiness.prerequisites.title',
  readiness: 'app.blueprint.readiness.readiness.title',
  schema: 'app.blueprint.readiness.schema.title',
}

const SENTENCES: Record<string, AppMessageKey> = {
  'contract:unchecked': 'app.blueprint.readiness.contract.unchecked',
  'outcome:met': 'app.blueprint.readiness.outcome.met',
  'outcome:no-architecture': 'app.blueprint.readiness.outcome.no-architecture',
  'outcome:single': 'app.blueprint.readiness.outcome.single',
  'outcome:unwired': 'app.blueprint.readiness.outcome.unwired',
  'prerequisites:unchecked': 'app.blueprint.readiness.prerequisites.unchecked',
  'readiness:many': 'app.blueprint.readiness.readiness.many',
  'readiness:met': 'app.blueprint.readiness.readiness.met',
  'readiness:no-architecture': 'app.blueprint.readiness.readiness.no-architecture',
  'readiness:none': 'app.blueprint.readiness.readiness.none',
  'readiness:one': 'app.blueprint.readiness.readiness.one',
  'schema:absent': 'app.blueprint.readiness.schema.absent',
  'schema:empty': 'app.blueprint.readiness.schema.empty',
  'schema:invalid': 'app.blueprint.readiness.schema.invalid',
  'schema:met': 'app.blueprint.readiness.schema.met',
}

const STATE_WORDS: Record<ReadinessState, AppMessageKey> = {
  met: 'app.blueprint.readiness.state-met',
  unchecked: 'app.blueprint.readiness.state-unchecked',
  unmet: 'app.blueprint.readiness.state-unmet',
}

const MARKS: Record<ReadinessState, { className: string; icon: React.ReactNode }> = {
  met: { className: styles.readinessMet, icon: <CheckOutlined aria-hidden /> },
  unchecked: { className: styles.readinessUnchecked, icon: <MinusOutlined aria-hidden /> },
  unmet: { className: styles.readinessUnmet, icon: <CloseOutlined aria-hidden /> },
}

const Row = ({ onFixForm, onFixNode, row }: { onFixForm: () => void; onFixNode: (id: string) => void; row: ReadinessRow }) => {
  const sentence = SENTENCES[`${row.criterion}:${row.variant}`]
  const mark = MARKS[row.state]
  return (
    <li className={styles.readinessRow} data-criterion={row.criterion} data-state={row.state}>
      <span className={`${styles.readinessMark} ${mark.className}`}>
        {mark.icon}
        <span className={styles.srOnly}>{t(STATE_WORDS[row.state])}</span>
      </span>
      <div className={styles.readinessBody}>
        <span className={styles.readinessTitle}>{t(TITLES[row.criterion])}</span>
        {sentence ? <span className={styles.fieldText}>{t(sentence, row.values)}</span> : null}
        {row.fix?.kind === 'node' ? (
          <Button
            aria-label={t('app.blueprint.readiness.readiness.fix-aria', { id: row.fix.id })}
            className={styles.readinessFix}
            onClick={() => onFixNode((row.fix as { id: string }).id)}
            size='small'
            type='link'
          >
            {t('app.blueprint.readiness.readiness.fix')}
          </Button>
        ) : null}
        {row.fix?.kind === 'form' ? (
          <Button className={styles.readinessFix} onClick={onFixForm} size='small' type='link'>
            {t('app.blueprint.readiness.schema.fix')}
          </Button>
        ) : null}
      </div>
    </li>
  )
}

export const ReadinessPanel = ({ onFixForm, onFixNode, optional, required }: {
  onFixForm: () => void
  onFixNode: (id: string) => void
  optional: ReadinessRow[]
  required: ReadinessRow[]
}) => (
  <section aria-label={t('app.blueprint.readiness.title')} className={styles.pane} data-testid='readiness-panel'>
    <div className={styles.paneHead}>
      <span className={styles.paneTitle}>{t('app.blueprint.readiness.title')}</span>
    </div>
    <div className={styles.section}>
      <p className={styles.fieldText}>{t('app.blueprint.readiness.intro')}</p>
      <ul className={styles.plainList}>
        {required.map((row) => <Row key={row.criterion} onFixForm={onFixForm} onFixNode={onFixNode} row={row} />)}
      </ul>
      <div className={styles.field}>
        <span className={styles.eyebrow}>{t('app.blueprint.readiness.optional')}</span>
        <ul className={styles.plainList}>
          {optional.map((row) => <Row key={row.criterion} onFixForm={onFixForm} onFixNode={onFixNode} row={row} />)}
        </ul>
      </div>
      <p className={styles.fieldText}>{t('app.blueprint.readiness.earned')}</p>
    </div>
  </section>
)

export default ReadinessPanel
