import { Alert, Collapse } from 'antd'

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
  // The apiserver's paths are for whoever reports or searches the refusal: one click away, not in the text.
  const details = fields.filter(({ field }) => field)
  return (
    <Alert
      className={styles.refusal}
      data-form-refusal
      description={(
        <>
          <ul className={styles.refusalList}>
            {shown.map(({ label, path }) => (
              <li key={path.join('.')}>
                <a
                  href={`#${path.join('_')}`}
                  onClick={(event) => { event.preventDefault(); onJump(path) }}
                >
                  {label}
                </a>
              </li>
            ))}
            {fields.length > shown.length ? <li>{t('app.widgets.form.refusal.more', { count: fields.length - shown.length })}</li> : null}
            {also.map(({ field, message }, index) => (
              <li className={styles.refusalAlso} key={`${field}-${index}`}>
                <b>{t('app.widgets.form.refusal.also')}</b>
                {' '}
                {/* No field of the form stands for it, so its path is all there is to say which it is. */}
                {field ? <><span className={styles.refusalPath}>{field}</span>: </> : null}
                {message}
              </li>
            ))}
          </ul>
          {details.length
            ? (
              <Collapse
                className={styles.refusalDetails}
                ghost
                items={[{
                  children: (
                    <ul className={styles.refusalList}>
                      {details.map(({ field, label }, index) => (
                        <li key={`${field}-${index}`}>{label}: <span className={styles.refusalPath}>{field}</span></li>
                      ))}
                    </ul>
                  ),
                  key: 'details',
                  label: t('app.widgets.form.refusal.details'),
                }]}
                size='small'
              />
            )
            : null}
        </>
      )}
      showIcon
      title={fields.length ? t('app.widgets.form.refusal.title', { count: fields.length }) : t('app.widgets.form.refusal.refused')}
      type='error'
    />
  )
}
