import { Alert, Button } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { draftClock, draftWhen, type StoredDraft } from './formDrafts'

/**
 * The action bar's note on the draft kept in this browser: when it was kept, and whether the form
 * holds anything newer ("Unsaved changes · draft saved 09:14").
 */
export const DraftStatus = ({ at, unsaved }: { at: number; unsaved: boolean }): React.ReactNode => {
  useTranslation()
  const time = draftClock(at)
  return (
    <span className={styles.draftStatus} data-form-draft-status>
      {unsaved ? t('app.widgets.form.draft.status-unsaved', { time }) : t('app.widgets.form.draft.status-saved', { time })}
    </span>
  )
}

/** A draft that came back with the form, said with its time, and the way to drop it. */
export const RestoredDraft = ({ draft, onDiscard }: { draft: StoredDraft; onDiscard: () => void }): React.ReactNode => {
  useTranslation()
  return (
    <Alert
      action={<Button onClick={onDiscard} size='small' type='link'>{t('app.widgets.form.draft.discard')}</Button>}
      className={styles.notice}
      data-form-restored-draft
      showIcon
      title={draft.savedAt ? t('app.widgets.form.draft.restored', { when: draftWhen(draft.savedAt) }) : t('app.widgets.form.draft.restored-undated')}
      type='info'
    />
  )
}
