import type { ReactNode } from 'react'

import type { Config } from '../../context/ConfigContext'

import styles from './Layout.module.css'

/**
 * The mark an administrator SAVED in Settings, for the Sider's brand band. Undefined means "draw the
 * Layout's own brand widget": with nothing saved the menu looks as it always did, and the installation's
 * preset `login.logoUrl` is not drawn here (it brands the sign-in page, as before).
 *
 *  - expanded: the saved logo, 24 px high;
 *  - collapsed: the saved symbol; with a logo but no symbol, the first letter of the installation's name
 *    (never the product's), and without a name the Layout's own compact widget.
 */
export const savedBrandMark = (config: Config | undefined, collapsed: boolean): ReactNode | undefined => {
  const brand = config?.brand
  if (!brand) { return undefined }
  const name = config?.login?.installationName?.trim() ?? ''
  const alt = brand.logoAlt ?? name
  if (!collapsed) {
    return brand.logoUrl ? <img alt={alt} className={styles.brandLogo} src={brand.logoUrl} /> : undefined
  }
  if (brand.symbolUrl) { return <img alt={alt} className={styles.brandSymbol} src={brand.symbolUrl} /> }
  const letter = [...name][0]?.toLocaleUpperCase()
  return brand.logoUrl && letter ? <span aria-label={name} className={styles.brandLetter} role='img'>{letter}</span> : undefined
}
