import { Button } from 'antd'
import type { ReactNode } from 'react'

import { useTranslation } from '../../i18n'

import styles from './Table.module.css'

/**
 * A column header with its time-zone switch (`timeZoneToggle`): the title, then a small text button that says
 * which zone the column's times are in now and, pressed, turns them to the other: viewer's time and UTC. It is a
 * real button (a tab stop, `aria-pressed` while UTC), and neither its click nor its Enter/Space reaches the
 * header, whose own click sorts the column.
 */
const TimeZoneToggle = ({ children, onToggle, utc }: { children: ReactNode; onToggle: () => void; utc: boolean }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.zoneHeader}>
      <div className={styles.zoneTitle}>{children}</div>
      <Button
        aria-label={utc ? t('app.widgets.table.time-zone.to-local') : t('app.widgets.table.time-zone.to-utc')}
        aria-pressed={utc}
        className={styles.zoneButton}
        onClick={(event) => { event.stopPropagation(); onToggle() }}
        onKeyDown={(event) => { event.stopPropagation() }}
        size='small'
        type='link'
      >
        {utc ? t('app.widgets.table.time-zone.utc') : t('app.widgets.table.time-zone.local')}
      </Button>
    </div>
  )
}

export default TimeZoneToggle
