/**
 * A link inside the rail's transcript (an action chip's URL, a run step's source). A page of this
 * portal — an app path, or an absolute URL on this origin — goes through the app's router in the
 * same tab, as AppLink does for widget data: opening it in a second tab used to split the
 * conversation from the page it was about. Only an external http(s) URL opens in a new tab. Any
 * other scheme is not a link the agent may hand out, so it renders as plain text.
 */
import type { ReactNode } from 'react'
import { Link, useInRouterContext } from 'react-router'

import { isAppPath } from '../AppLink/AppLink'

type Target = { kind: 'app'; to: string } | { kind: 'external'; href: string } | { kind: 'none' }

/** Where `href` leads: a route of this app, an external http(s) page, or nowhere safe. */
export const railLinkTarget = (href: string, origin: string = window.location.origin): Target => {
  if (isAppPath(href)) {
    return { kind: 'app', to: href }
  }
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { kind: 'none' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { kind: 'none' }
  }
  return url.origin === origin
    ? { kind: 'app', to: `${url.pathname}${url.search}${url.hash}` }
    : { href: url.href, kind: 'external' }
}

/** `plainClassName` styles the text when `href` is no safe link (the link's own underline would lie). */
export const RailLink = ({ children, className, href, plainClassName }: { children: ReactNode; className?: string; href: string; plainClassName?: string }) => {
  const inRouter = useInRouterContext()
  const target = railLinkTarget(href)
  if (target.kind === 'app') {
    return inRouter ? <Link className={className} to={target.to}>{children}</Link> : <a className={className} href={target.to}>{children}</a>
  }
  if (target.kind === 'external') {
    return <a className={className} href={target.href} rel='noreferrer' target='_blank'>{children}</a>
  }
  return <span className={plainClassName}>{children}</span>
}
