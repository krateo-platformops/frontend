import { Alert, Button } from 'antd'

import { t } from '../../i18n'

import styles from './Form.module.css'

/**
 * Stands where a source's texts would be when the source gave nothing (Form `sourcePicks`): the reason as text anyone can read, on a phone
 * too (the same reason is in the tooltip of the greyed Submit, which nobody sees without a pointer), and a way to ask again. A service that
 * answered 429 is said to be busy, not absent: the person asks again when they choose, nothing asks for them.
 */
export const SourceUnavailable = ({ busy, retry }: { busy?: boolean; retry: (() => void) | undefined }): React.ReactNode => (
  <Alert
    action={retry ? <Button htmlType='button' onClick={retry} size='small' type='link'>{t('app.common.failed-part.try-again')}</Button> : undefined}
    className={styles.sourceUnavailable}
    role='status'
    showIcon
    title={busy ? t('app.widgets.form.service-busy') : t('app.widgets.form.service-unreachable')}
    type='warning'
  />
)
