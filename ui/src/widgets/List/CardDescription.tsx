import { withTimeTokens } from '../../components/TimeText/withTimeTokens'

import type { ResolvedRow } from './itemTemplate'
import styles from './ListView.module.css'

/**
 * The text under a card's title: the description (clamped to two lines), then the optional status line (`statusNote`) and the optional note
 * (`descriptionNote`), each in a block of its own and outside the clamp, so a long description never hides them. A card with neither line
 * draws the description alone, as it always did; a card with no text draws nothing (no band).
 */
export const CardDescription = ({ row }: { row: ResolvedRow }) => {
  const description = row.description ? <div className={styles.cardDesc}>{withTimeTokens(row.description)}</div> : null
  if (!row.statusNote && !row.descriptionNote) { return description }
  return (
    <div className={styles.cardDescGroup}>
      {description}
      {row.statusNote ? <div className={styles.cardStatusNote}>{withTimeTokens(row.statusNote)}</div> : null}
      {row.descriptionNote ? <div className={styles.cardDescNote}>{row.descriptionNote}</div> : null}
    </div>
  )
}
