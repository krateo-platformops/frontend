/**
 * The browser tab's icon: Agentiko's when the agent is licensed on this install, Krateo's otherwise.
 *
 * index.html declares the Krateo set, so the tab is right before any JavaScript runs and on an install
 * without the licence nothing changes. Once config.json is loaded, a licensed install swaps every icon
 * link for its Agentiko file. Decided from config alone, not from AgentikoProvider, because the provider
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
  const licensed = licensedByConfig(api)
  useEffect(() => {
    applyFavicon(licensed ? 'agentiko' : 'krateo')
  }, [licensed])
}
