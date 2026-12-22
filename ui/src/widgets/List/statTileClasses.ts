import type { CSSProperties } from 'react'

import type { ItemTemplate } from './itemTemplate'
import styles from './ListView.module.css'

/** The classes of a statistic tile's antd Card: the look the template asks for (`tileTitleVariant`, `tileSize`), and the hover of a tile that navigates. */
export const statCardClass = (template: ItemTemplate, navigates: boolean): string => [
  styles.statCard,
  navigates ? styles.clickable : '',
  template.tileTitleVariant === 'eyebrow' ? styles.statEyebrow : '',
  template.tileSize === 'compact' ? styles.statCompact : '',
].filter(Boolean).join(' ')

/** The classes of the list item holding a tile: `tileDividers` adds the rule between neighbouring tiles. */
export const statItemClass = (template: ItemTemplate): string => (template.tileDividers ? `${styles.statItem} ${styles.statDivided}` : styles.statItem)

/** A tile's number: muted when the data has none (a dash, not a zero), in the tile's colour when it resolves one, else the neutral ink. */
export const statValueStyle = (missing: boolean, accentCode: string | undefined): CSSProperties | undefined => {
  if (missing) { return { opacity: 0.45 } }
  return accentCode ? { color: accentCode } : undefined
}
