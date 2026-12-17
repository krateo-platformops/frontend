import type { ReactNode } from 'react'

import styles from './ListView.module.css'

/**
 * A row's avatar, title and description. antd's `List.Item.Meta` writes the title as an `<h4>`, which
 * on a page whose headings stop at the title is a skipped level (axe `heading-order`), on every row of
 * every list; a row's name is a label, not a section of the page. Same layout, plain blocks.
 */
export const RowMeta = ({ avatar, description, regular, title }: { avatar?: ReactNode; description?: ReactNode; regular?: boolean; title?: ReactNode }) => (
  <div className={styles.meta}>
    {avatar && <div className={styles.metaAvatar}>{avatar}</div>}
    <div className={styles.metaContent}>
      {title && <div className={regular ? `${styles.metaTitle} ${styles.metaTitleRegular}` : styles.metaTitle}>{title}</div>}
      {description && <div className={styles.metaDescription}>{description}</div>}
    </div>
  </div>
)
