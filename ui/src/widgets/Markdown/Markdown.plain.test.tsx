// @vitest-environment jsdom
/**
 * `plain: true`: the string is shown as text and nothing in it is interpreted, line breaks kept; a copy and a download
 * carry the exact string, byte for byte, time tokens untouched (an auditor compares a checksum).
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Markdown from './Markdown'

const copied = vi.hoisted(() => ({ text: '' }))
vi.mock('react-copy-to-clipboard-ts', () => ({
  CopyToClipboard: ({ children, onCopy, text }: { children: React.ReactElement; onCopy: () => void; text: string }) => (
    <span onClick={() => { copied.text = text; onCopy() }}>{children}</span>
  ),
}))

afterEach(cleanup)

const SOURCE = '# not a heading\n**not bold** [link](/login) ![i](https://other.example/p.png)\n  kept  spaces\n{ago:2026-11-25T14:08:00Z}\n\n```\ncode\n```'
const view = (extra: Record<string, unknown> = {}) => render(
  <MemoryRouter><Markdown resourcesRefs={{ items: [] }} uid='m' widget={{} as never} widgetData={{ markdown: SOURCE, plain: true, ...extra }} /></MemoryRouter>,
).container

describe('Markdown plain', () => {
  it('shows the string as it is: nothing interpreted, no time element, line breaks kept', () => {
    const container = view()
    expect(container.querySelectorAll('h1, strong, a, img, time, pre')).toHaveLength(0)
    expect(container.textContent).toBe(SOURCE)
    expect(container.querySelector('[class*=plain]')).not.toBeNull()
  })

  it('a copy gives the exact string, time token untouched', () => {
    view({ allowCopy: true })
    fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }))
    expect(copied.text).toBe(SOURCE)
  })

  it('a download is the exact string, time token untouched', () => {
    // jsdom's Blob cannot be read back, so the parts it is built from are what is read.
    const written: unknown[] = []
    vi.stubGlobal('Blob', vi.fn(function capture(parts: unknown[]) { written.push(parts.join('')) }))
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    view({ allowDownload: true })
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    vi.unstubAllGlobals()
    expect(written).toEqual([SOURCE])
  })

  it('without plain the same string is interpreted (the control)', () => {
    const container = view({ plain: false })
    expect(container.querySelectorAll('h1').length).toBe(1)
  })
})
