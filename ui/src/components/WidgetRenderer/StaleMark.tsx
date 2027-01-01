import styles from './StaleMark.module.css'

/**
 * One dot for everything in a card (or the page header) that may be out of date, in its title row. `label` names the parts it speaks for
 * (context/StaleNoteContext `useStaleGroup`), for a screen reader and on hover. `corner`: the card has no title row.
 */
export const StaleMark = ({ corner = false, label }: { corner?: boolean; label: string }) => (
  <span className={corner ? `${styles.mark} ${styles.corner}` : styles.mark} role='img' title={label} />
)

/**
 * The same dot in the corner of each card of a part that is several cards side by side (`useMarksOwnCards`). Decoration only: the part
 * around the cards has the name, once.
 */
export const StaleCardCorner = () => <span aria-hidden className={`${styles.mark} ${styles.corner} ${styles.quiet}`} />
