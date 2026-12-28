import { icon as findIcon, type IconDefinition, type IconProp, parse } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon as LibraryIcon, type FontAwesomeIconProps } from '@fortawesome/react-fontawesome'

import { everyIconLoaded, iconsInstalled } from './registry'
import { useEveryIconWhen } from './useEveryIcon'

/**
 * THE ONE FONT AWESOME COMPONENT. Same props and same drawing as the library's, with one addition: a name that the program does not
 * carry (registry.ts) asks for the file with every icon, holds its place (an empty box of the size the icon will have, so that nothing around it moves when the file arrives) until it is there, and then draws. After that (or when the name is
 * in no pack at all) it is the library's own component, so a name nobody knows is exactly what it was: nothing drawn, and the library's note. Any name, also one a chart or a customer's page writes as a string, is found: the file with every icon is the whole set.
 * Import THIS, never `@fortawesome/react-fontawesome` (FontAwesomeIcon.test.tsx).
 */
// The same reading of an `icon` prop as the library's own component makes (`'fa-plus'`, `['fas', 'plus']`, a lookup, a definition), so that
// "is this name known" gives the answer the drawing will.
const isDefinition = (icon: IconProp): icon is IconDefinition => typeof icon === 'object' && !Array.isArray(icon) && 'icon' in icon && 'iconName' in icon && 'prefix' in icon

const known = (icon: IconProp): boolean => {
  try {
    const lookup = isDefinition(icon) ? icon : parse.icon(icon)

    return lookup !== undefined && lookup !== null && findIcon(lookup) !== undefined
  } catch {
    return false
  }
}

/** The empty box that stands where an icon will be drawn, in the size the icon will have, so nothing around it moves when the icon arrives. */
export const IconPlace = ({ className, fixedWidth, size, style }: Pick<FontAwesomeIconProps, 'className' | 'fixedWidth' | 'size' | 'style'>) => {
  const classes = ['svg-inline--fa', fixedWidth ? 'fa-fw' : '', size ? `fa-${size}` : '', className ?? ''].filter(Boolean).join(' ')

  // The library's svg is 1em high, and 1em wide for a fixed-width icon; the box is the same, so the line does not change height or width by more than a hair.
  return <span aria-hidden='true' className={classes} data-icon-pending='' style={{ display: 'inline-block', height: '1em', verticalAlign: '-0.125em', width: fixedWidth ? '1.25em' : '1em', ...style }} />
}

export const FontAwesomeIcon = (props: FontAwesomeIconProps) => {
  const missing = iconsInstalled() && !everyIconLoaded() && !known(props.icon)
  useEveryIconWhen(missing, JSON.stringify(props.icon))

  if (!missing) { return <LibraryIcon {...props} /> }

  return <IconPlace className={props.className} fixedWidth={props.fixedWidth} size={props.size} style={props.style} />
}
