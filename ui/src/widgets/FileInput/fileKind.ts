/**
 * What a chosen file IS, decided from its first bytes and checked against its extension: the name alone
 * is never believed (a JPEG renamed `logo.png` is a JPEG).
 */
export type FileKind = 'gif' | 'jpeg' | 'pdf' | 'png' | 'svg' | 'unknown' | 'webp'

export const MEDIA_TYPES: Readonly<Record<Exclude<FileKind, 'unknown'>, string>> = {
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
}

const EXTENSIONS: Readonly<Record<string, FileKind>> = {
  gif: 'gif', jpeg: 'jpeg', jpg: 'jpeg', pdf: 'pdf', png: 'png', svg: 'svg', webp: 'webp',
}

export const kindOfMedia = (media: string): FileKind => {
  const found = (Object.entries(MEDIA_TYPES) as [FileKind, string][]).find(([, type]) => type === media)
  return found ? found[0] : 'unknown'
}

/** The kind a file's extension claims; `unknown` for a name with no extension or an extension that is not one of ours. */
export const kindOfName = (name: string): FileKind => {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? 'unknown' : (EXTENSIONS[name.slice(dot + 1).toLowerCase()] ?? 'unknown')
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((value, index) => bytes[offset + index] === value)

const ascii = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.slice(from, to))

/** An SVG is text: after a byte-order mark and white space it opens with `<`, and an `<svg` tag comes early. */
const looksLikeSvg = (bytes: Uint8Array): boolean => {
  const head = new TextDecoder('utf-8').decode(bytes.slice(0, 4096)).replace(/^\uFEFF/, '')
    .trimStart()
  return head.startsWith('<') && /<svg[\s>]/i.test(head)
}

export const kindOfBytes = (bytes: Uint8Array): FileKind => {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) { return 'png' }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) { return 'jpeg' }
  if (ascii(bytes, 0, 4) === 'GIF8') { return 'gif' }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') { return 'webp' }
  if (ascii(bytes, 0, 5) === '%PDF-') { return 'pdf' }
  return looksLikeSvg(bytes) ? 'svg' : 'unknown'
}

/** A PNG's width and height, from its IHDR chunk; undefined when the header is cut short. */
export const pngSize = (bytes: Uint8Array): { height: number; width: number } | undefined => {
  if (bytes.length < 24) { return undefined }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { height: view.getUint32(20), width: view.getUint32(16) }
}
