import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Input, Space } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'

/**
 * Editor for a list of SECRET strings (`items: { format: password }`): one masked input per entry
 * — where a plain string list is a tags Select that would show every value as a chip.
 */
export const SecretListInput = ({ onChange, value }: { onChange?: (next: string[] | undefined) => void; value?: unknown }): React.ReactNode => {
  useTranslation()
  const entries = Array.isArray(value) ? value.map((entry) => (typeof entry === 'string' ? entry : '')) : []
  const commit = (next: string[]) => { onChange?.(next.length ? next : undefined) }
  return (
    <>
      {entries.map((entry, index) => (
        <Space align='baseline' className={styles.mapRow} key={index}>
          <Input.Password
            aria-label={t('app.widgets.form.entry', { index: index + 1 })}
            autoComplete='new-password'
            onChange={(event) => { commit(entries.map((each, i) => (i === index ? event.target.value : each))) }}
            value={entry}
          />
          <MinusCircleOutlined aria-label={t('app.widgets.form.remove-entry', { index: index + 1 })} onClick={() => { commit(entries.filter((_, i) => i !== index)) }} />
        </Space>
      ))}
      <Button block icon={<PlusOutlined />} onClick={() => { onChange?.([...entries, '']) }} type='dashed'>
        {t('app.widgets.form.add-entry')}
      </Button>
    </>
  )
}
