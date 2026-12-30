/**
 * The browser tab's icon: Agentiko's when the agent is licensed on this install, Krateo's otherwise.
 *
 * index.html declares a plain symbol that is nobody's, because only config.json says whose portal this is. Once
 * it is loaded, every icon link gets the Krateo file, or the Agentiko one on a licensed install. Decided from config alone, not from AgentikoProvider, because the provider
 * lives inside the signed-in shell and the login page should wear the same icon.
 */
import { useEffect } from 'react'

import type { Config } from '../../context/ConfigContext'

import { licensedByConfig } from './licence'

export type FaviconBrand = 'agentiko' | 'krateo'

type IconFiles = { apple: string; png: string; svg: string }

export const FAVICON_FILES: Record<FaviconBrand, IconFiles> = {
  agentiko: { apple: '/apple-touch-icon-agentiko.png', png: '/favicon-agentiko.png', svg: '/favicon-agentiko.svg' },
  krateo: { apple: '/apple-touch-icon.png', png: '/favicon.png', svg: '/favicon.svg' },
}

const fileFor = (link: HTMLLinkElement, files: IconFiles): string => {
  if (link.rel === 'apple-touch-icon') { return files.apple }
  return link.type === 'image/svg+xml' ? files.svg : files.png
}

/** Point the document's icon links at one brand's files. */
export const applyFavicon = (brand: FaviconBrand, doc: Document = document): void => {
  const files = FAVICON_FILES[brand]
  doc.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((link) => {
    const href = fileFor(link, files)
    if (link.getAttribute('href') === href) { return }
    // A new element, not a changed href: not every browser repaints the tab when only the href changes.
    const next = link.cloneNode() as HTMLLinkElement
    next.setAttribute('href', href)
    link.replaceWith(next)
  })
}

/** Keep the tab's icon in step with the licence that config.json declares. */
export const useLicenceFavicon = (api: Partial<Config['api']> | null | undefined): void => {
  const known = Boolean(api)
  const licensed = licensedByConfig(api)
  useEffect(() => {
    if (known) { applyFavicon(licensed ? 'agentiko' : 'krateo') }
  }, [known, licensed])
}

const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A tab icon drawn from one letter: the installation's first letter, white on the product's violet. */
export const letterIconHref = (letter: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#7c3aed"/><text x="16" y="23" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="700" fill="#fff">${escapeXml(letter)}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/**
 * The tab's icon for a SAVED brand: the saved symbol; with a saved logo and no symbol, the installation's first
 * letter; otherwise nothing (undefined), so the licence's icon stands. A preset `login.logoUrl` alone changes no icon.
 */
export const savedIconHref = (config: Config | undefined): string | undefined => {
  const brand = config?.brand
  if (!brand) { return undefined }
  if (brand.symbolUrl) { return brand.symbolUrl }
  const letter = [...(config?.login?.installationName?.trim() ?? '')][0]?.toLocaleUpperCase()
  return brand.logoUrl && letter ? letterIconHref(letter) : undefined
}

/** Point the document's icon links at one address. An SVG is not an apple-touch icon, so those links keep what they have. */
export const applyIconHref = (href: string, doc: Document = document): void => {
  const svg = href.startsWith('data:image/svg+xml') || /\.svg(\?|$)/i.test(href)
  doc.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((link) => {
    if (link.rel === 'apple-touch-icon' && svg) { return }
    const next = link.cloneNode() as HTMLLinkElement
    next.setAttribute('href', href)
    next.removeAttribute('sizes')
    if (link.rel === 'icon') { next.setAttribute('type', svg ? 'image/svg+xml' : 'image/png') }
    link.replaceWith(next)
  })
}

/** Keep the tab's icon in step with the brand saved in Settings. Declared after useLicenceFavicon, so it has the last word. */
export const useSavedFavicon = (config: Config | undefined): void => {
  const href = savedIconHref(config)
  useEffect(() => {
    if (href) { applyIconHref(href) }
  }, [href])
}
