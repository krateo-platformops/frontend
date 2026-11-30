/**
 * The selected state, in words — the side panel of mockup screen 8.
 *
 * The canvas lights the machine; this says what the light means: what RENDERS in the state, what
 * ENTERS in it, what is WITHHELD, and what has to become true to LEAVE it. All of it is the
 * stepper model's (`stepperModel`), which derives it from the same edges the graph draws, so the
 * panel and the picture cannot disagree.
 *
 * SHIMS ARE SEPARATE. A `lifecycle` resource is outside the sequence — it renders while a legacy
 * reference exists, whatever the state — so it is listed apart rather than counted as rendering
 * in S1 or withheld until S4, either of which would be a claim about the machine that is false.
 */
import { type AppMessageKey, t, useTranslation } from '../../i18n'

import type { ChartArchitecture } from './architecture'
import { describeLeave, type ArchitectureView } from './architectureView'
import styles from './BlueprintBuilder.module.css'
import type { StepperModel } from './stepperModel'

/** Why there is no machine to show, per shape of the architecture file. */
const NO_MACHINE: Record<Exclude<ArchitectureView['status'], 'ok'>, AppMessageKey> = {
  absent: 'app.blueprint.state.no-machine.absent',
  cycle: 'app.blueprint.state.no-machine.cycle',
  invalid: 'app.blueprint.state.no-machine.invalid',
  unreadable: 'app.blueprint.state.no-machine.unreadable',
}

/** A resource as a list names it: its id, and ×N when one card stands for every item of a forEach. */
const named = (architecture: ChartArchitecture, ids: string[]): string =>
  ids.map((id) => (architecture.resources.find((node) => node.id === id)?.forEach ? t('app.blueprint.state.each', { id }) : id)).join(' · ')

/** "nothing — everything renders" is true of a last state, and a strange thing to say of an empty chart. */
const withheldText = (architecture: ChartArchitecture, model: StepperModel): string => {
  if (model.withheld.length) {
    return named(architecture, model.withheld)
  }
  return model.initial ? t('app.blueprint.state.nothing') : t('app.blueprint.state.nothing-renders')
}

const Field = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <div className={styles.field}>
    <span className={styles.eyebrow}>{label}</span>
    {children}
  </div>
)

/** The variant a Conditions strip selected (screens 8b/8c): its name, and what it keeps out. */
export interface StateVariant {
  label: string
  absent: readonly string[]
}

export const StatePanel = ({ model, variant, view }: { model: StepperModel | null; variant?: StateVariant | null; view: ArchitectureView }) => {
  const { t } = useTranslation()
  if (view.status !== 'ok' || !model) {
    return (
      <section aria-label={t('app.blueprint.state.title')} className={styles.pane}>
        <div className={styles.paneHead}><span className={styles.paneTitle}>{t('app.blueprint.state.title')}</span></div>
        <div className={styles.section}>
          <p className={styles.fieldText}>{t(view.status === 'ok' ? NO_MACHINE.invalid : NO_MACHINE[view.status])}</p>
        </div>
      </section>
    )
  }
  const { architecture } = view
  const shims = architecture.resources.filter((node) => node.lifecycle)
  let leaves: React.ReactNode
  if (model.initial) {
    leaves = <span className={styles.fieldText}>{t('app.blueprint.state.nothing-yet')}</span>
  } else if (model.level === model.total - 1) {
    leaves = <span className={styles.fieldText}>{t('app.blueprint.state.last')}</span>
  } else if (!model.leavesWhen.length) {
    leaves = (
      <span className={styles.fieldText}>
        {t('app.blueprint.state.next-reconcile', { next: model.level + 2 })}
      </span>
    )
  } else {
    leaves = (
      <ul className={styles.plainList}>
        {model.leavesWhen.map((condition) => (
          <li className={styles.fieldValue} key={`${condition.from}->${condition.to}`}>{describeLeave(condition)}</li>
        ))}
      </ul>
    )
  }

  return (
    <section aria-label={t('app.blueprint.state.title')} className={styles.pane}>
      <div className={styles.paneHead}>
        <span className={styles.paneTitle}>{t('app.blueprint.state.named', { label: model.label })}</span>
        {model.name ? <span className={styles.countPill}>{model.name}</span> : null}
        <span className={styles.spacer} />
        <span className={styles.fieldText}>{t('app.blueprint.state.of', { count: model.total })}</span>
      </div>
      <div className={styles.section} data-testid='state-panel'>
        {variant ? (
          <Field label={t('app.blueprint.state.variant')}>
            <span className={styles.fieldValue}>{variant.label}</span>
          </Field>
        ) : null}
        <Field label={t('app.blueprint.state.renders')}>
          <span className={styles.fieldValue}>{model.lit.length ? named(architecture, model.lit) : t('app.blueprint.state.nothing-yet-short')}</span>
        </Field>
        {model.frontier.length && !model.initial ? (
          <Field label={t('app.blueprint.state.enters')}>
            <span className={styles.fieldValue}>{named(architecture, model.frontier)}</span>
          </Field>
        ) : null}
        {variant?.absent.length ? (
          <Field label={t('app.blueprint.state.not-rendered')}>
            <span className={styles.fieldValue}>{variant.absent.join(' · ')}</span>
          </Field>
        ) : null}
        <Field label={t('app.blueprint.state.withheld')}>
          <span className={styles.fieldValue}>{withheldText(architecture, model)}</span>
        </Field>
        <Field label={t('app.blueprint.state.leaves')}>{leaves}</Field>
        {shims.length ? (
          <Field label={t('app.blueprint.state.outside')}>
            <ul className={styles.plainList}>
              {shims.map((node) => (
                <li className={styles.fieldText} key={node.id}>
                  <span className={styles.fieldValue}>{node.id}</span>
                  {node.lifecycle === 'shim'
                    ? t('app.blueprint.state.shim')
                    : t('app.blueprint.state.descriptor')}
                </li>
              ))}
            </ul>
          </Field>
        ) : null}
      </div>
    </section>
  )
}

export default StatePanel
