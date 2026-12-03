import { Alert } from 'antd'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'
import type { Refusal } from './refusal'

/** The Alert lists this many fields as links; the rest are counted. */
export const MAX_LINKS = 5

/**
 * What a save the apiserver refused came to, above the form: which fields need attention, each a
 * link that goes to it, and the causes no field of the form carries ("Also refused"). When none
 * matched it is "Save refused", with no count: there is nothing to point at.
 */
export const RefusalAlert = ({ onJump, refusal }: { onJump: (path: FieldPath) => void; refusal: Refusal }): React.ReactNode => {
  useTranslation()
  const { also, fields } = refusal
  const shown = fields.slice(0, MAX_LINKS)
  return (
    <Alert
      className={styles.refusal}
      data-form-refusal
      description={(
        <ul className={styles.refusalList}>
          {shown.map(({ field, label, path }) => (
            <li key={path.join('.')}>
              <a
                href={`#${path.join('_')}`}
                onClick={(event) => { event.preventDefault(); onJump(path) }}
              >
                {label}
              </a>
              {' '}
              <span className={styles.refusalPath}>{field}</span>
            </li>
          ))}
          {fields.length > shown.length ? <li>{t('app.widgets.form.refusal.more', { count: fields.length - shown.length })}</li> : null}
          {also.map(({ field, message }, index) => (
            <li className={styles.refusalAlso} key={`${field}-${index}`}>
              <b>{t('app.widgets.form.refusal.also')}</b>
              {' '}
              {field ? <><span className={styles.refusalPath}>{field}</span>: </> : null}
              {message}
            </li>
          ))}
        </ul>
      )}
      showIcon
      title={fields.length ? t('app.widgets.form.refusal.title', { count: fields.length }) : t('app.widgets.form.refusal.refused')}
      type='error'
    />
  )
}
