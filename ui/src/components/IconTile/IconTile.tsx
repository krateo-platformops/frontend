import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { getColorCode } from '../../theme/palette'

import styles from './IconTile.module.css'

/**
 * The leading icon tile: a rounded square in a soft tint of a palette colour, the glyph in the colour. The one drawing of it:
 * a List row's `iconVariant: tile` and the icon of a result page (a sign-in outcome, a page that is not there) both come
 * here, so the two cannot drift apart. `size` is the row's own tile (`default`) or twice it (`large`, a whole page).
 */
export const IconTile = ({ className, color, icon, size = 'default' }: {
  /** A caller's own placement of the tile (a row that stretches it), never its colour or its size step. */
  className?: string
  /** A palette colour name (src/schemas/color.schema.json): info, warning, success, error, ... */
  color: string | undefined
  icon: IconProp
  size?: 'default' | 'large'
}) => {
  const code = getColorCode(color)
  return (
    <span
      className={[styles.tile, size === 'large' ? styles.large : '', className ?? ''].filter(Boolean).join(' ')}
      data-testid='icon-tile'
      style={{ backgroundColor: `color-mix(in srgb, ${code} 14%, var(--light-color))`, color: code }}
    >
      <FontAwesomeIcon aria-hidden icon={icon} />
    </span>
  )
}

export default IconTile
