/**
 * The Conditions strip (mockup screens 8b/8c): one switch per `when` path, starting at what
 * values.yaml gives, switching which variant of the machine the stepper and the canvas show. A
 * VIEW control — it writes nothing — so it never disarms publish. Renders nothing for a chart
 * with no conditions.
 */
import { Button, Segmented } from 'antd'

import { useTranslation, t } from '../../i18n'

import canvas from './ArchitectureCanvas.module.css'
import styles from './BlueprintBuilder.module.css'
import type { Condition } from './conditions'

export interface ConditionsStripProps {
  conditions: readonly Condition[]
  positions: Readonly<Record<string, boolean>>
  onChange: (path: string, on: boolean) => void
  onReset: () => void
}

const defaultNote = (condition: Condition): string => {
  if (!condition.inValues) { return t('app.blueprint.conditions.not-in-values') }
  return condition.byDefault ? t('app.blueprint.conditions.values-sets') : t('app.blueprint.conditions.values-empty')
}

export const ConditionsStrip = ({ conditions, onChange, onReset, positions }: ConditionsStripProps) => {
  const { t } = useTranslation()
  if (!conditions.length) {
    return null
  }
  const changed = conditions.some((condition) => positions[condition.path] !== condition.byDefault)
  return (
    <div aria-label={t('app.blueprint.conditions.title')} className={canvas.conditions} role='group'>
      <span className={styles.eyebrow}>{t('app.blueprint.conditions.title')}</span>
      {conditions.map((condition) => (
        <span className={canvas.condition} key={condition.path}>
          <code>{condition.path}</code>
          <Segmented
            aria-label={condition.path}
            onChange={(value) => onChange(condition.path, value === 'set')}
            options={[{ label: t('app.blueprint.conditions.set'), value: 'set' }, { label: t('app.blueprint.conditions.empty'), value: 'empty' }]}
            size='small'
            value={positions[condition.path] === false ? 'empty' : 'set'}
          />
          <span className={styles.fieldText}>
            {defaultNote(condition)}
          </span>
        </span>
      ))}
      {changed ? <Button onClick={onReset} size='small'>{t('app.blueprint.conditions.reset')}</Button> : null}
    </div>
  )
}
