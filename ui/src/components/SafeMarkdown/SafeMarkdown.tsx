/**
 * The one Markdown renderer for text that comes from data: the Markdown widget and the Agentiko chat.
 *
 * IMAGES ONLY FROM THIS ORIGIN. An image is drawn only when its address is a path of this app (`/assets/…`, not `//host`
 * or `/\host`) or a `data:image/` URL that is not SVG. Any other image is not loaded: it becomes its alternative text and
 * its address as an ordinary visible link, so a person can still see what the text pointed at and decide. There is no option
 * to switch it back on.
 *
 * LINKS. A page of this app goes through the router; any other link opens in a new tab with rel `noopener noreferrer`, and
 * when the words of the link look like an address that is not the real one, the real host is shown beside it.
 */
import { isValidElement, type ReactNode } from 'react'
import { default as ReactMarkdown, defaultUrlTransform, type Components, type Options } from 'react-markdown'

import { AppPathLink, isAppPath } from '../AppLink/AppLink'

/** A raster picture inlined in the text. SVG is refused: it can carry script and external references. */
const isDataImage = (src: string | undefined): src is string => !!src && /^data:image\/(?!svg)[a-z0-9.+-]+[;,]/i.test(src)

/** May this address be drawn as an image? */
export const isOwnImage = (src: string | undefined): src is string =>
  // A browser drops tabs and line breaks from an address, so `/<tab>/host` would be `//host`: never a path of this app.
  (isAppPath(src) && !/[\t\n\r]/.test(src)) || isDataImage(src)

/** The host of an absolute http(s) address, else undefined. */
const hostOf = (address: string | undefined): string | undefined => {
  if (!address) { return undefined }
  try {
    const url = new URL(address)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.host : undefined
  } catch {
    return undefined
  }
}

/** The words of a link read as an address (`example.com/x`, `https://example.com`), or undefined when they are words. */
const addressIn = (text: string): string | undefined => {
  const trimmed = text.trim()
  if (/\s/.test(trimmed) || !/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(trimmed)) { return undefined }
  return hostOf(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
}

const textOf = (node: ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') { return String(node) }
  if (Array.isArray(node)) { return node.map(textOf).join('') }
  // The words may be bold or code: `[**example.com**](…)` claims an address like the plain words do.
  if (isValidElement<{ children?: ReactNode }>(node)) { return textOf(node.props.children) }
  return ''
}

/**
 * The path (with query and hash) of an absolute http(s) address whose origin is EXACTLY this app's: a page of this app,
 * written in full. Anything else (another host, our host as a prefix or as the user name of another address, another port
 * or scheme) is not ours and gets undefined.
 */
export const ownOriginPath = (href: string | undefined, origin: string = window.location.origin): string | undefined => {
  if (!href) { return undefined }
  try {
    const url = new URL(href)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.origin !== origin) { return undefined }
    const path = `${url.pathname}${url.search}${url.hash}`
    return isAppPath(path) ? path : undefined
  } catch {
    return undefined
  }
}

/** A link from the text: a page of this app in the same tab, anything else in a new tab, the real host shown when the words claim another. */
export const SafeLink = ({ children, href }: { children?: ReactNode; href?: string }) => {
  if (isAppPath(href)) { return <AppPathLink href={href}>{children}</AppPathLink> }
  const own = ownOriginPath(href)
  if (own) { return <AppPathLink href={own}>{children}</AppPathLink> }
  const shown = addressIn(textOf(children))
  const real = hostOf(href)
  return (
    <>
      <a href={href} rel='noopener noreferrer' target='_blank'>{children}</a>
      {shown && real && shown.toLowerCase() !== real.toLowerCase() ? <> ({real})</> : null}
    </>
  )
}

/** An image of this origin is drawn; any other is its alternative text and its address as a link, nothing loaded. */
export const SafeImage = ({ alt, src }: { alt?: string; src?: string | Blob }) => {
  const address = typeof src === 'string' ? src : undefined
  if (isOwnImage(address)) { return <img alt={alt ?? ''} src={address} /> }
  return (
    <>
      {alt}
      {alt && address ? ' ' : null}
      {address ? <>(<a href={address} rel='noopener noreferrer' target='_blank'>{address}</a>)</> : null}
    </>
  )
}

/** react-markdown drops `data:` addresses; a picture inlined in the text keeps its own, nothing else changes. */
const urlTransform: NonNullable<Options['urlTransform']> = (url, key, node) =>
  (key === 'src' && node.tagName === 'img' && isDataImage(url) ? url : defaultUrlTransform(url))

export const SafeMarkdown = ({ components, ...options }: Options) => {
  const merged: Components = { a: SafeLink, img: SafeImage, ...components }
  return <ReactMarkdown {...options} components={merged} urlTransform={urlTransform} />
}

export default SafeMarkdown
