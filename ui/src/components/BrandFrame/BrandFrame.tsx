/**
 * The sign-in card's brand, as parts any surface can draw: the band with the logo, and the
 * "to Krateo PlatformOps · <installation>" line under a heading.
 *
 * WHERE THE BRAND COMES FROM. The frontend's own config, `config.login` (ConfigMap-mountable per
 * install, read before any backend identity): the logo and its alt, falling back to the bundled
 * mark, and the installation's name. Never from a widget CR — a page cannot claim to be another
 * installation. The sign-in page (pages/Login) and the Card widget's `brand` frame both draw these,
 * so a branded page reads as the same installation the sign-in card names.
 *
 * The config is read without the throwing hook: a branded Card rendered with no ConfigProvider
 * above it (a test, a preview) draws the bundled logo and the bare product line.
 */
import { createContext, useContext } from 'react'

import logo from '../../assets/images/logo_big.svg'
import { savedName } from '../../context/brandJson'
import { type Config, ConfigContext } from '../../context/ConfigContext'
import { useTranslation } from '../../i18n'

import styles from './BrandFrame.module.css'

export const DEFAULT_LOGO_ALT = 'Krateo | PlatformOps'

export interface Brand {
  logoAlt: string
  logoSrc: string
  /** absent when the install sets none */
  installationName?: string
  /** The saved own name of an installation that also has its own logo: it replaces the product name ("to <name>"). */
  ownName?: string
}

/** The brand `config.login` sets, with the bundled logo and alt in place of any it leaves out. */
export const brandOf = (branding: Config['login']): Brand => {
  // A saved name goes with an own logo in place of the product name; with the bundled logo the product name stays and the name is the installation line.
  const name = savedName(branding?.name)
  const ownLogo = Boolean(branding?.logoUrl)
  return {
    installationName: (name && !ownLogo ? name : undefined) ?? (branding?.installationName?.trim() || undefined),
    logoAlt: branding?.logoAlt ?? DEFAULT_LOGO_ALT,
    logoSrc: branding?.logoUrl || logo,
    ownName: ownLogo ? name : undefined,
  }
}

/** `brandOf` the config above, or the bundled brand when there is none. */
export const useBrand = (): Brand => brandOf(useContext(ConfigContext)?.config?.login)

/** The brand gradient band, carrying the logo. */
export const BrandBand = ({ logoAlt, logoSrc }: Pick<Brand, 'logoAlt' | 'logoSrc'>) => (
  <div className={styles.band}>
    <img alt={logoAlt} className={styles.logo} src={logoSrc} />
  </div>
)

/** "to Krateo PlatformOps", followed by the installation's name when the install sets one. */
export const InstallationLine = ({ installationName, ownName }: Pick<Brand, 'installationName' | 'ownName'>) => {
  const { t } = useTranslation()
  if (ownName) { return <p className={styles.to}>{t('app.auth.brand.to-name', { name: ownName })}</p> }
  return (
    <p className={styles.to}>
      {t('app.auth.brand.to-product')}
      {installationName && <> · <span className={styles.installation}>{installationName}</span></>}
    </p>
  )
}

/**
 * The band and the line with the brand read from the config above, for a widget. Components, not a
 * hook in the widget, so a widget reads the config only when it draws a brand: an unbranded Card or
 * Form never touches it.
 */
export const BrandBandFromConfig = () => {
  const { logoAlt, logoSrc } = useBrand()
  return <BrandBand logoAlt={logoAlt} logoSrc={logoSrc} />
}

export const InstallationLineFromConfig = () => {
  const { installationName, ownName } = useBrand()
  return <InstallationLine installationName={installationName} ownName={ownName} />
}

/** The class of the brand's display-face heading. */
export const brandTitleClass = styles.title

/** The class of a block holding the heading and the installation line, in a container with its own gap. */
export const brandHeadingClass = styles.heading

/**
 * Whether the content is inside a branded frame (the Card widget's `brand`). A widget that draws a
 * heading — the Form's `title` — draws it as the brand heading, with the installation line under
 * it, so the line goes with the heading when a Result replaces the form, as the sign-in card's
 * heading and line go together.
 */
export const BrandFrameContext = createContext(false)
