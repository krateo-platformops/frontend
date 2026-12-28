// @vitest-environment jsdom
/**
 * "Copy details for your administrator": it says "Copied" only when the browser really copied. When it
 * would not (a page on plain http has no clipboard, or the person refused it) the person is told so and given
 * the line, selected, to copy by hand: never a "Copied" that did not happen.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const write = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>())
vi.mock('../../utils/writeClipboard', () => ({ writeClipboard: write }))

const { default: CopyDetailsButton } = await import('./CopyDetailsButton')

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => {
  cleanup()
  write.mockReset()
})

const LINE = '/audit · alex · groups: devs · 2026-12-24 20:00 UTC'
const click = () => { fireEvent.click(screen.getByRole('button', { name: /Copy details for your administrator/ })) }

describe('CopyDetailsButton', () => {
  it('copies the line, then says Copied, in the button and to a screen reader', async () => {
    write.mockResolvedValue(true)
    render(<CopyDetailsButton text={LINE} />)
    click()
    expect(await screen.findByRole('button', { name: /Copied/ })).toBeTruthy()
    expect(write).toHaveBeenCalledWith(LINE)
    expect(screen.getByRole('status').textContent).toBe('Copied')
    expect(screen.queryByText('Not copied')).toBeNull()
  })

  it('when the browser would not copy it does NOT say Copied: it says so and shows the line to copy by hand', async () => {
    write.mockResolvedValue(false)
    render(<CopyDetailsButton text={LINE} />)
    click()
    expect(await screen.findByText('The browser would not let this page copy. Select the text and copy it by hand.')).toBeTruthy()
    expect(screen.queryByText('Copied')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Copied/ })).toBeNull()
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Copy details for your administrator/ })
    expect(box.value).toBe(LINE)
    expect(box.readOnly).toBe(true)
    expect(screen.getByRole('status').textContent).toBe('Not copied')
  })

  it('the next click tries again, and a copy that then works says Copied', async () => {
    write.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    render(<CopyDetailsButton text={LINE} />)
    click()
    await screen.findByText(/would not let this page copy/)
    click()
    expect(await screen.findByRole('button', { name: /Copied/ })).toBeTruthy()
    await waitFor(() => { expect(screen.queryByText(/would not let this page copy/)).toBeNull() })
  })

  it('a button with its own label keeps it, and the failure still says so', async () => {
    write.mockResolvedValue(false)
    render(<CopyDetailsButton label='Copy this' text={LINE} />)
    fireEvent.click(screen.getByRole('button', { name: /Copy this/ }))
    expect(await screen.findByText(/would not let this page copy/)).toBeTruthy()
  })
})
