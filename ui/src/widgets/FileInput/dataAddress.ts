import { t } from '../../i18n'
import { getLocale } from '../../i18n/locale'

import { type FileKind, kindOfMedia } from './fileKind'

/**
 * The field holds a file as ONE string, a data address: `data:<media type>;base64,<bytes>`. These helpers make
 * one, read what one says about itself, and put its size in words. A data address is never shown whole.
 */
const PATTERN = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/]*={0,2})$/i

export const toDataAddress = (media: string, bytes: Uint8Array): string => {
  let binary = ''
  for (let at = 0; at < bytes.length; at += 0x8000) { binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000)) }
  return `data:${media};base64,${btoa(binary)}`
}

export interface DataAddress { bytes: number; kind: FileKind; media: string }

export const readDataAddress = (value: unknown): DataAddress | undefined => {
  if (typeof value !== 'string') { return undefined }
  const found = PATTERN.exec(value)
  if (!found) { return undefined }
  const [, media = '', body = ''] = found
  const padding = [...body.slice(-2)].filter((char) => char === '=').length
  return { bytes: Math.floor((body.length * 3) / 4) - padding, kind: kindOfMedia(media.toLowerCase()), media }
}

/** "4.2 KB", "340 KB", "1.5 MB": 1 KB is 1024 bytes, so a limit of 102400 reads "100 KB". */
export const formatBytes = (bytes: number): string => {
  const locale = getLocale()
  const number = (value: number, digits: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)
  if (bytes < 1024) { return `${number(bytes, 0)} B` }
  if (bytes < 1024 * 1024) { return `${number(bytes / 1024, bytes < 10240 ? 1 : 0)} KB` }
  return `${number(bytes / 1024 / 1024, 1)} MB`
}

export const kindLabel = (kind: FileKind): string => (kind === 'unknown' ? '' : kind.toUpperCase())

/** What a data address stands for where text goes (a confirmation, a review): "SVG file · 4.2 KB". Undefined for any other value. */
export const describeDataAddress = (value: unknown): string | undefined => {
  const read = readDataAddress(value)
  return read ? t('app.widgets.fileinput.file-summary', { name: t('app.widgets.fileinput.file-type', { type: kindLabel(read.kind) || read.media }), size: formatBytes(read.bytes) }) : undefined
}
