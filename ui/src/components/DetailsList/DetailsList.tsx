import { RightOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useId, useState } from 'react'

import { useTranslation } from '../../i18n'
import { DataLink } from '../AppLink/AppLink'

import styles from './DetailsList.module.css'

export interface DetailsItem {
  /** A portal path (router, same tab) or any other URL (new tab). Without it the item is text. */
  href?: string
  text: string
}

/**
 * A "Details" disclosure holding a list of items, each text or a link: a real button (reached by Tab,
 * toggled by Enter or Space, `aria-expanded` says which way it is) over a panel that stays in the DOM,
 * hidden, so `aria-controls` always points at something. Shared by Paragraph and Alert (`detailsItems`).
 */
const DetailsList = ({ items, label }: { items: readonly DetailsItem[]; label?: string }) => {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  if (items.length === 0) { return null }

  return (
    <div className={styles.details}>
      <Button
        aria-controls={id}
        aria-expanded={open}
        className={styles.toggle}
        icon={<RightOutlined aria-hidden className={open ? styles.chevronOpen : styles.chevron} />}
        onClick={() => { setOpen((previous) => !previous) }}
        size='small'
        type='link'
      >
        {label ?? t('app.widgets.alert.details')}
      </Button>
      <ul className={styles.list} hidden={!open} id={id}>
        {items.map(({ href, text }, index) => <li key={index}>{href ? <DataLink href={href}>{text}</DataLink> : text}</li>)}
      </ul>
    </div>
  )
}

export default DetailsList
