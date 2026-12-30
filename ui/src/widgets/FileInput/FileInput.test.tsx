// @vitest-environment jsdom
/**
 * FileInput: a Form control that holds a file as ONE data-address string.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import { describeDataAddress, formatBytes, readDataAddress, toDataAddress } from './dataAddress'
import FileInput, { type FileInputWidgetData, judgeFile } from './FileInput'
import { kindOfBytes, kindOfName } from './fileKind'

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 64, 0, 0, 0, 64, 8, 6, 0, 0, 0])
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46])
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><rect width="24" height="12"/></svg>'

const file = (parts: BlobPart[], name: string, type = '') => new File(parts, name, { type })
const rules = { accept: ['image/png', 'image/svg+xml'], inspect: 'svg', maxBytes: 100 * 1024 } as const

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(() => { document.body.innerHTML = '' })

describe('what a file is', () => {
  it('is decided from the first bytes, and a renamed file is not believed', () => {
    expect(kindOfBytes(PNG)).toBe('png')
    expect(kindOfBytes(JPEG)).toBe('jpeg')
    expect(kindOfBytes(new TextEncoder().encode(`\uFEFF  ${SVG}`))).toBe('svg')
    expect(kindOfBytes(new TextEncoder().encode('hello'))).toBe('unknown')
    expect(kindOfName('Logo.PNG')).toBe('png')
    expect(kindOfName('noextension')).toBe('unknown')
  })

  it('a data address says its type and size, and the size reads in words', () => {
    const address = toDataAddress('image/png', PNG)
    expect(address.startsWith('data:image/png;base64,')).toBe(true)
    expect(readDataAddress(address)).toMatchObject({ bytes: PNG.length, kind: 'png' })
    expect(readDataAddress('https://example.com/a.png')).toBeUndefined()
    expect(formatBytes(4300)).toBe('4.2 KB')
    expect(formatBytes(340 * 1024)).toBe('340 KB')
    expect(describeDataAddress(address)).toBe(`PNG file · ${formatBytes(PNG.length)}`)
    expect(describeDataAddress('plain text')).toBeUndefined()
  })
})

describe('judging a chosen file', () => {
  it('takes a PNG and holds it as a data address', async () => {
    const verdict = await judgeFile(file([PNG], 'mark.png'), rules)
    expect(verdict).toEqual({ address: toDataAddress('image/png', PNG) })
  })

  it('refuses a file over the limit before reading it, naming its size and the limit', async () => {
    const big = file([new Uint8Array(340 * 1024)], 'logo.png')
    expect(await judgeFile(big, rules)).toEqual({ message: 'logo.png is 340 KB. The most allowed is 100 KB. Choose a smaller file.' })
  })

  it('refuses another type, and a name that lies about the bytes', async () => {
    expect(await judgeFile(file([JPEG], 'logo.jpg'), rules)).toEqual({ message: 'logo.jpg is a JPEG image. Choose PNG or SVG.' })
    expect(await judgeFile(file([JPEG], 'logo.png'), rules)).toEqual({ message: 'logo.png is a JPEG image. Choose PNG or SVG.' })
  })

  it('without accept takes every type it can tell, and names them all when it refuses one (#1537)', async () => {
    const open = { maxBytes: 100 * 1024 }
    expect(await judgeFile(file([PNG], 'logo.png'), open)).toHaveProperty('address')
    expect(await judgeFile(file([JPEG], 'logo.jpg'), { accept: [] })).toHaveProperty('address')
    expect(await judgeFile(file(['hello'], 'notes.txt'), open)).toEqual({
      message: 'notes.txt is not a type this field takes. Choose GIF, JPEG, PDF, PNG, SVG, or WEBP.',
    })
  })

  it('refuses an SVG with a script, with the reason, and keeps the cleaned drawing of a good one', async () => {
    const bad = await judgeFile(file(['<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'], 'bad.svg'), rules)
    expect(bad).toEqual({ message: 'This SVG was not used. It contains a script (a <script> element). Export it again as plain SVG, or choose a PNG.' })
    const good = await judgeFile(file([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><!-- note --><rect width="24" height="12"/></svg>`], 'ok.svg'), rules)
    expect('address' in good && atob(good.address.split(',')[1] ?? '')).not.toMatch(/note/)
  })

  it('applies the pixel limits', async () => {
    expect(await judgeFile(file([PNG], 'big.png'), { ...rules, maxPixels: 32 })).toEqual({ message: 'big.png is 64 × 64 pixels. The most allowed is 32 on a side.' })
    expect(await judgeFile(file([SVG], 'wide.svg'), { ...rules, square: true })).toEqual({ message: 'wide.svg is 24 × 12 pixels. Choose a square image.' })
  })
})

const mount = (widgetData: FileInputWidgetData, initialValues: Record<string, unknown> = {}) => {
  let formRef: ReturnType<typeof Form.useForm>[0] | undefined
  const Host = () => {
    const [form] = Form.useForm()
    formRef = form
    return <Form form={form} initialValues={initialValues}><FileInput {...({ uid: 'u', widgetData } as unknown as WidgetProps<FileInputWidgetData>)} /></Form>
  }
  return { ...render(<Host />), form: () => formRef! }
}

describe('FileInput in a Form', () => {
  const data = { accept: ['image/png', 'image/svg+xml'], inspect: 'svg', label: 'Logo', maxBytes: 102400, name: 'logo', preview: 'image' } as FileInputWidgetData

  it('hides the browser\'s own file control inline, because antd\'s Form style sheet outranks the class', () => {
    mount(data)
    expect(screen.getByTestId('file-input').style.display).toBe('none')
  })

  it('says no file is chosen, and what it takes', () => {
    mount(data)
    expect(screen.getByText('No file chosen.')).toBeTruthy()
    expect(screen.getByText('PNG or SVG, up to 100 KB.')).toBeTruthy()
    expect(screen.getByText('Choose a file')).toBeTruthy()
  })

  it('holds the chosen file as the field\'s string, shows its name and size and a preview, and Remove empties it', async () => {
    const { container, form } = mount(data)
    fireEvent.change(screen.getByTestId('file-input'), { target: { files: [file([PNG], 'mark.png')] } })
    await waitFor(() => { expect(form().getFieldValue('logo')).toBe(toDataAddress('image/png', PNG)) })
    expect(screen.getByText(`mark.png · ${formatBytes(PNG.length)}`)).toBeTruthy()
    expect(container.querySelector('img')?.getAttribute('src')).toBe(toDataAddress('image/png', PNG))
    fireEvent.click(screen.getByText('Remove'))
    expect(form().getFieldValue('logo')).toBe('')
  })

  it('draws the preview at the size it will really have where it is used, when the widget says so', () => {
    const held = toDataAddress('image/png', PNG)
    const { container } = mount({ ...data, previewHeight: 24, previewWidth: 188 }, { logo: held })
    const image = container.querySelector('img')
    expect(image?.style.height).toBe('24px')
    expect(image?.style.maxWidth).toBe('min(100%, 188px)')
  })

  it('CONTROL: without a size the preview carries no inline size (it is limited by its style sheet only)', () => {
    const { container } = mount(data, { logo: toDataAddress('image/png', PNG) })
    const image = container.querySelector('img')
    expect(image?.getAttribute('style')).toBeNull()
  })

  it('a refused file leaves the previous value and says why', async () => {
    const before = toDataAddress('image/png', PNG)
    const { form } = mount(data, { logo: before })
    fireEvent.change(screen.getByTestId('file-input'), { target: { files: [file([JPEG], 'photo.jpg')] } })
    await waitFor(() => { expect(screen.getByRole('alert').textContent).toBe('photo.jpg is a JPEG image. Choose PNG or SVG.') })
    expect(form().getFieldValue('logo')).toBe(before)
  })
})
