import { UploadOutlined } from '@ant-design/icons'
import { Button, Form } from 'antd'
import { type DragEvent, useEffect, useRef, useState } from 'react'

import { t } from '../../i18n'
import { getLocale } from '../../i18n/locale'
import type { WidgetProps } from '../../types/Widget'
import { useRegisterFieldLabel } from '../Form/useRegisterFieldLabel'

import { formatBytes, kindLabel, readDataAddress, toDataAddress } from './dataAddress'
import styles from './FileInput.module.css'
import type { FileInput as WidgetType } from './FileInput.type'
import { type FileKind, kindOfBytes, kindOfMedia, kindOfName, MEDIA_TYPES, pngSize } from './fileKind'
import { cleanSvg, type SvgRefusal } from './svgClean'

export type FileInputWidgetData = WidgetType['spec']['widgetData']

interface Rules {
  accept?: readonly string[] | undefined
  inspect?: 'none' | 'svg' | undefined
  maxBytes?: number | undefined
  maxPixels?: number | undefined
  square?: boolean | undefined
}

/**
 * The media types the control takes: the author's `accept`, or, when it is unset or empty, every type the control
 * can tell from its bytes (#1537). Without this an unset `accept` refused every file and left its sentence empty.
 */
export const acceptedTypes = (accept: readonly string[] | undefined): readonly string[] =>
  (accept && accept.length > 0 ? accept : Object.values(MEDIA_TYPES))

/** "PNG or SVG": the accepted types in words, in the viewer's language. */
const typesInWords = (accept: readonly string[] | undefined): string => {
  const names = acceptedTypes(accept).map((media) => kindLabel(kindOfMedia(media))).filter((name) => name !== '')
  return new Intl.ListFormat(getLocale(), { style: 'long', type: 'disjunction' }).format(names)
}

const REASONS: Record<SvgRefusal, string> = {
  doctype: 'app.widgets.fileinput.svg-reason.doctype',
  event: 'app.widgets.fileinput.svg-reason.event',
  external: 'app.widgets.fileinput.svg-reason.external',
  html: 'app.widgets.fileinput.svg-reason.html',
  'not-svg': 'app.widgets.fileinput.svg-reason.not-svg',
  script: 'app.widgets.fileinput.svg-reason.script',
}

const KIND_WORDS: Record<FileKind, string> = {
  gif: 'app.widgets.fileinput.kind.gif',
  jpeg: 'app.widgets.fileinput.kind.jpeg',
  pdf: 'app.widgets.fileinput.kind.pdf',
  png: 'app.widgets.fileinput.kind.png',
  svg: 'app.widgets.fileinput.kind.svg',
  unknown: 'app.widgets.fileinput.kind.unknown',
  webp: 'app.widgets.fileinput.kind.webp',
}

/** A picture's size when the browser can read it (a JPEG, a WebP, a GIF); undefined when it cannot, so the limit is not applied. */
const decodedSize = (bytes: Uint8Array, media: string): Promise<{ height: number; width: number } | undefined> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(undefined)
      return
    }
    const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: media }))
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ height: image.naturalHeight, width: image.naturalWidth })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(undefined)
    }
    image.src = url
  })

/** A file's bytes: `arrayBuffer()` where the browser has it, a FileReader where it does not. */
const readBuffer = (file: File): Promise<ArrayBuffer> => {
  if (typeof file.arrayBuffer === 'function') { return file.arrayBuffer() }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => { resolve(reader.result as ArrayBuffer) }
    reader.onerror = () => { reject(reader.error ?? new Error('unreadable')) }
    reader.readAsArrayBuffer(file)
  })
}

/**
 * What is wrong with a chosen file, as the sentence shown under the field, or the data address to hold. The size
 * is judged before the file is read; the type from its first bytes and its extension; an SVG is cleaned; the
 * pixel limits come last.
 */
export const judgeFile = async (file: File, rules: Rules): Promise<{ address: string } | { message: string }> => {
  const { accept, inspect, maxBytes, maxPixels, square } = rules
  const { name } = file
  const limit = maxBytes === undefined ? undefined : formatBytes(maxBytes)
  const tooLarge = (size: number) => ({ message: t('app.widgets.fileinput.too-large', { max: limit ?? '', name, size: formatBytes(size) }) })
  if (maxBytes !== undefined && file.size > maxBytes) { return tooLarge(file.size) }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await readBuffer(file))
  } catch {
    return { message: t('app.widgets.fileinput.unreadable', { name }) }
  }

  const kind = kindOfBytes(bytes)
  const claimed = kindOfName(name)
  const allowed = acceptedTypes(accept).map(kindOfMedia)
  if (kind === 'unknown' || !allowed.includes(kind) || (claimed !== 'unknown' && claimed !== kind)) {
    return { message: t('app.widgets.fileinput.wrong-type', { kind: t(KIND_WORDS[kind] as Parameters<typeof t>[0]), name, types: typesInWords(accept) }) }
  }

  let stored = bytes
  let dimensions: { height: number; width: number } | undefined
  if (kind === 'svg') {
    const verdict = inspect === 'svg' ? cleanSvg(new TextDecoder('utf-8').decode(bytes)) : undefined
    if (verdict && !verdict.ok) {
      const reason = t(REASONS[verdict.reason] as Parameters<typeof t>[0], { attr: verdict.attr ?? '' })
      return { message: t('app.widgets.fileinput.svg-refused', { reason }) }
    }
    if (verdict) {
      stored = new TextEncoder().encode(verdict.svg)
      if (verdict.width !== undefined && verdict.height !== undefined) { dimensions = { height: verdict.height, width: verdict.width } }
    }
  } else if (kind === 'png') {
    dimensions = pngSize(bytes)
  } else if (maxPixels !== undefined || square) {
    dimensions = await decodedSize(bytes, MEDIA_TYPES[kind])
  }
  if (maxBytes !== undefined && stored.length > maxBytes) { return tooLarge(stored.length) }

  if (dimensions) {
    const { height, width } = dimensions
    if (maxPixels !== undefined && Math.max(width, height) > maxPixels) {
      return { message: t('app.widgets.fileinput.too-many-pixels', { height: Math.round(height), max: maxPixels, name, width: Math.round(width) }) }
    }
    if (square && Math.abs(width - height) > 1) {
      return { message: t('app.widgets.fileinput.not-square', { height: Math.round(height), name, width: Math.round(width) }) }
    }
  }
  return { address: toDataAddress(MEDIA_TYPES[kind], stored) }
}

/** The relative luminance (0 to 1) of an sRGB colour. */
const luminance = (red: number, green: number, blue: number): number => {
  const channel = (value: number) => {
    const unit = value / 255
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

/**
 * Whether the picture barely differs from the surface it is shown on: the average luminance of its visible pixels against
 * the surface colour. False whenever the browser cannot say (no canvas, an unreadable colour), so a warning is never invented.
 */
const isFaint = (src: string, surface: string): Promise<boolean> =>
  new Promise((resolve) => {
    try {
      const probe = document.createElement('canvas')
      const context = probe.getContext('2d', { willReadFrequently: true })
      if (!context) {
        resolve(false)
        return
      }
      context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(`--${surface}`).trim()
      context.fillRect(0, 0, 1, 1)
      const [sr = 0, sg = 0, sb = 0] = context.getImageData(0, 0, 1, 1).data
      const image = new Image()
      image.onload = () => {
        try {
          probe.width = 64; probe.height = 64
          context.clearRect(0, 0, 64, 64)
          context.drawImage(image, 0, 0, 64, 64)
          const { data } = context.getImageData(0, 0, 64, 64)
          let sum = 0
          let seen = 0
          for (let at = 0; at < data.length; at += 4) {
            if ((data[at + 3] ?? 0) > 64) {
              sum += luminance(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0)
              seen += 1
            }
          }
          if (seen === 0) {
            resolve(true)
            return
          }
          const [mark, ground] = [sum / seen, luminance(sr, sg, sb)]
          resolve((Math.max(mark, ground) + 0.05) / (Math.min(mark, ground) + 0.05) < 1.6)
        } catch { resolve(false) }
      }
      image.onerror = () => { resolve(false) }
      image.src = src
    } catch { resolve(false) }
  })

interface ControlProps extends Rules {
  disabled?: boolean | undefined
  onChange?: (value: string) => void
  preview?: 'image' | 'none' | undefined
  previewHeight?: number | undefined
  previewWidth?: number | undefined
  surface?: string | undefined
  value?: string
}

/** The control `Form.Item` injects `value` / `onChange` into. The field holds a data address, or an empty string. */
const FileControl = ({ accept, disabled, inspect, maxBytes, maxPixels, onChange, preview, previewHeight, previewWidth, square, surface, value }: ControlProps) => {
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string>()
  const [refused, setRefused] = useState<string>()
  const [faint, setFaint] = useState(false)
  const [dragging, setDragging] = useState(false)
  const held = readDataAddress(value)

  useEffect(() => {
    let current = true
    if (!held || !surface || !value) {
      setFaint(false)
      return undefined
    }
    void isFaint(value, surface).then((result) => {
      if (current) { setFaint(result) }
    })
    return () => { current = false }
  }, [held, surface, value])

  const take = async (file: File | undefined) => {
    if (!file || disabled) { return }
    const verdict = await judgeFile(file, { accept, inspect, maxBytes, maxPixels, square })
    if ('message' in verdict) {
      setRefused(verdict.message)
      return
    }
    setRefused(undefined)
    setFileName(file.name)
    onChange?.(verdict.address)
  }

  const remove = () => {
    setFileName(undefined)
    setRefused(undefined)
    onChange?.('')
  }

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void take(event.dataTransfer.files[0])
  }

  const hint = maxBytes === undefined
    ? typesInWords(accept)
    : t('app.widgets.fileinput.hint', { max: formatBytes(maxBytes), types: typesInWords(accept) })

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- dropping a file is a convenience; the button and the native input are the accessible way
    <div
      className={`${styles.root ?? ''} ${dragging ? (styles.dragging ?? '') : ''}`}
      onDragLeave={() => { setDragging(false) }}
      onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
      onDrop={drop}
    >
      <div className={styles.top}>
        <div className={styles.info}>
          {held
            ? <span className={styles.summary}>{t('app.widgets.fileinput.file-summary', { name: fileName ?? t('app.widgets.fileinput.file-type', { type: kindLabel(held.kind) || held.media }), size: formatBytes(held.bytes) })}</span>
            : <span className={styles.none}>{t('app.widgets.fileinput.none')}</span>}
        </div>
        {held && preview === 'image'
          ? <div className={styles.preview} style={surface ? { background: `var(--${surface})` } : undefined}><img alt='' src={value} style={previewHeight || previewWidth ? { height: previewHeight, maxWidth: previewWidth ? `min(100%, ${previewWidth}px)` : undefined } : undefined} /></div>
          : null}
      </div>
      <div className={styles.actions}>
        <Button disabled={disabled} icon={<UploadOutlined />} onClick={() => { input.current?.click() }}>
          {held ? t('app.widgets.fileinput.replace') : t('app.widgets.fileinput.choose')}
        </Button>
        {held ? <Button disabled={disabled} onClick={remove} type='text'>{t('app.widgets.fileinput.remove')}</Button> : null}
      </div>
      <input
        accept={acceptedTypes(accept).join(',')}
        className={styles.input}
        data-testid='file-input'
        onChange={(event) => { void take(event.target.files?.[0]); event.target.value = '' }}
        ref={input}
        // antd's `.ant-form input[type=file] { display: block }` outranks the class inside every Form, so the control is hidden inline
        style={{ display: 'none' }}
        tabIndex={-1}
        type='file'
      />
      <span className={styles.hint}>{hint}</span>
      {refused ? <span className={styles.refused} role='alert'>{refused}</span> : null}
      {faint && !refused ? <span className={styles.faint} role='status'>{t('app.widgets.fileinput.faint')}</span> : null}
    </div>
  )
}

/**
 * A form control that takes one file and holds it as a data address: a `Form.Item` bound by `name`, meant to live
 * inside a `Form` widget's context, so the file takes part in the form's dirty state, its unsaved bar, Discard and the
 * confirmation. A refused file leaves the previous value and says why under the field.
 */
const FileInput = ({ uid, widgetData }: WidgetProps<FileInputWidgetData>) => {
  const { accept, disabled, inspect, label, maxBytes, maxPixels, name, preview, previewHeight, previewWidth, required, square, surface } = widgetData
  useRegisterFieldLabel(name, label)

  return (
    <Form.Item
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: `${label ?? name} is required`, required: true }] : undefined}
    >
      <FileControl accept={accept} disabled={disabled} inspect={inspect} maxBytes={maxBytes} maxPixels={maxPixels} preview={preview} previewHeight={previewHeight} previewWidth={previewWidth} square={square} surface={surface} />
    </Form.Item>
  )
}

export default FileInput
