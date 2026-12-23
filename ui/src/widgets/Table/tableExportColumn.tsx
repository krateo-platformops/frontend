import type { HTMLAttributes, ReactNode } from 'react'

import { t } from '../../i18n'

import styles from './Table.module.css'

/**
 * The export control alone, in a pinned trailing header cell with no body content: for a table that has an export control and no row-actions
 * column to hold it. Pinned to the trailing edge (antd's sticky column), as the row-actions column is, so the control stays on the box's edge
 * while the table scrolls sideways. `width` is always the control plus its padding: the column has no cell in any row, so left to antd's auto layout it took a share of the
 * spare width (a third of a phone's table) from the text beside it.
 */
export const exportColumnOf = (uid: string, exportControl: ReactNode, only: boolean, width: number | undefined) => (only
  ? [{
    fixed: 'right' as const,
    key: `${uid}-col-export`,
    onHeaderCell: () => ({ className: styles.exportCell, exportControl }) as HTMLAttributes<HTMLElement>,
    render: () => null,
    title: <span className={styles.srOnly}>{t('app.widgets.table.export')}</span>,
    width,
  }]
  : [])
