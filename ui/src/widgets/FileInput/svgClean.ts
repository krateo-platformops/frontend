/**
 * The check an SVG goes through in the browser before it is stored: it tells the person what is wrong, refuses
 * active content, and keeps only the cleaned drawing. It is a HELP, not the protection: what protects is that
 * a logo is only ever shown through an `<img>`, which runs nothing, and is served with a policy that blocks the rest.
 *
 * Refused (not silently stripped): a script, an event attribute, a picture or style from another address,
 * embedded HTML, a DOCTYPE or entity definition, and anything that is not an SVG drawing. Dropped without a
 * word: comments, `metadata`, and the other tools' namespaces (Inkscape, Sketch, Illustrator).
 */
const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/'
const XHTML_NS = 'http://www.w3.org/1999/xhtml'

export type SvgRefusal = 'doctype' | 'event' | 'external' | 'html' | 'not-svg' | 'script'

export type SvgVerdict =
  | { height: number | undefined; ok: true; svg: string; width: number | undefined }
  | { attr?: string; ok: false; reason: SvgRefusal }

/** A reference that stays inside the drawing (`#id`) or is a small picture embedded as data. */
const localReference = (value: string): boolean => {
  const text = value.trim()
  return text.startsWith('#') || /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i.test(text)
}

/** CSS that reaches outside the drawing: an `@import`, a `url(` that is not `#id` or an embedded image, or `expression(`. */
const reachesOut = (css: string): boolean => {
  if (/@import|expression\s*\(|javascript:/i.test(css)) { return true }
  const urls = [...css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)]
  return urls.some((found) => !localReference(found[2] ?? ''))
}

const length = (value: string | null): number | undefined => {
  if (!value || /%|em|ex/.test(value)) { return undefined }
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

/** Why an attribute is refused, if it is: an event handler, a script address, or a reference that leaves the drawing. */
const refusalOf = (attribute: Attr): SvgVerdict | undefined => {
  const attr = attribute.name.toLowerCase()
  const { value } = attribute
  if (attr.startsWith('on')) { return { attr: attribute.name, ok: false, reason: 'event' } }
  if (/^\s*javascript:/i.test(value)) { return { ok: false, reason: 'script' } }
  if ((attr === 'href' || attr === 'xlink:href') && !localReference(value)) { return { ok: false, reason: 'external' } }
  if ((attr === 'style' || /url\(/i.test(value)) && reachesOut(value)) { return { ok: false, reason: 'external' } }
  return undefined
}

export const cleanSvg = (source: string): SvgVerdict => {
  const text = source.replace(/^\uFEFF/, '')
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) { return { ok: false, reason: 'doctype' } }
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = doc.documentElement
  if (doc.getElementsByTagName('parsererror').length > 0 || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) {
    return { ok: false, reason: 'not-svg' }
  }

  const drop: Node[] = []
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION)
  let verdict: SvgVerdict | undefined
  for (let node = walker.nextNode(); node && !verdict; node = walker.nextNode()) {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      drop.push(node)
      continue
    }
    const element = node as Element
    const name = element.localName.toLowerCase()
    if (element.namespaceURI === XHTML_NS || name === 'foreignobject' || name === 'iframe' || name === 'embed' || name === 'object') {
      verdict = { ok: false, reason: 'html' }
    } else if (element.namespaceURI !== SVG_NS) {
      drop.push(element)
    } else if (name === 'script') {
      verdict = { ok: false, reason: 'script' }
    } else if (name === 'metadata') {
      drop.push(element)
    } else if (name === 'style' && reachesOut(element.textContent ?? '')) {
      verdict = { ok: false, reason: 'external' }
    } else {
      for (const attribute of [...element.attributes]) {
        verdict = refusalOf(attribute)
        if (verdict) { break }
        const space = attribute.namespaceURI
        // Another tool's attribute (inkscape:label, sodipodi:*) or namespace declaration: leftovers, dropped quietly.
        if ((space !== null && space !== XLINK_NS && space !== XML_NS && space !== XMLNS_NS) || (space === XMLNS_NS && !['xmlns', 'xmlns:xlink'].includes(attribute.name.toLowerCase()))) {
          element.removeAttributeNode(attribute)
        }
      }
    }
  }
  if (verdict) { return verdict }
  drop.forEach((node) => { node.parentNode?.removeChild(node) })

  const box = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const fromBox = box.length === 4 && box.every(Number.isFinite) ? { height: box[3], width: box[2] } : undefined
  return {
    height: length(root.getAttribute('height')) ?? fromBox?.height,
    ok: true,
    svg: new XMLSerializer().serializeToString(root),
    width: length(root.getAttribute('width')) ?? fromBox?.width,
  }
}
