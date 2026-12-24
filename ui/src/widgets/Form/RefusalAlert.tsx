import { Alert, Collapse } from 'antd'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { fieldDomId } from './fieldDomId'
import styles from './Form.module.css'
import type { Refusal } from './refusal'

/** The Alert lists this many fields as links; the rest are counted. */
export const MAX_LINKS = 5

/**
 * What a save the apiserver refused came to, above the form: which fields need attention, each a
 * link that goes to it, and the causes no field of the form carries. When none matched it is
 * "Save refused", with no count, and says what the apiserver said (its sentence, else its first cause) before any "Also refused":
 * that label is only for a cause ADDITIONAL to one already shown.
 */
export const RefusalAlert = ({ formId, onJump, refusal }: { formId: string; onJump: (path: FieldPath) => void; refusal: Refusal }): React.ReactNode => {
  useTranslation()
  const { fields, message } = refusal
  // "Also refused" is for what comes AFTER something already said: a marked field, or the apiserver's own
  // sentence. With neither, the first cause is the one said, plainly, and only the rest are "also".
  const said = fields.length > 0 || !!message
  const lead = said ? undefined : refusal.also[0]
  const also = said ? refusal.also : refusal.also.slice(1)
  // No field of the form stands for a cause, so its path is all there is to say which it is.
  const cause = ({ field, message: text }: { field: string; message: string }) => <>{field ? <><span className={styles.refusalPath}>{field}</span>: </> : null}{text}</>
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
                  href={`#${fieldDomId(formId, path)}`}
                  onClick={(event) => { event.preventDefault(); onJump(path) }}
                >
                  {label}
                </a>
              </li>
            ))}
            {fields.length > shown.length ? <li>{t('app.widgets.form.refusal.more', { count: fields.length - shown.length })}</li> : null}
            {message ? <li className={styles.refusalAlso} key='status'>{message}</li> : null}
            {lead ? <li className={styles.refusalAlso} key='lead'>{cause(lead)}</li> : null}
            {also.map((entry, index) => (
              <li className={styles.refusalAlso} key={`${entry.field}-${index}`}>
                <b>{t('app.widgets.form.refusal.also')}</b>
                {' '}
                {cause(entry)}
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
