// @vitest-environment jsdom
/**
 * The waiting window's props, built as pure data like the confirm modal's: while it waits there is no X, no Esc and no click outside; only
 * the stop button leaves, and it has the focus. After the wait ended (a stop, a refusal) the window can be closed like any other.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { Button, theme } from 'antd'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildAwaitModalProps, type AwaitView } from './awaitWindow'

afterEach(cleanup)

const waiting: AwaitView = { entries: [], keepOpen: 'Keep this page open.', message: '2 of 3 deleted', phase: 'waiting', stopLabel: 'Stop waiting', title: 'Waiting', tone: 'info' }
const ended: AwaitView = { ...waiting, message: 'You stopped waiting.', phase: 'ended', title: 'Stopped', tone: 'warning' }

/** The buttons of a footer built as an element, an array of them, or a row (Flex) holding them. */
const buttonsOf = (footer: unknown): Array<ReactElement<{ autoFocus?: boolean; children?: unknown; onClick?: () => void }>> => {
  const inner = isValidElement(footer) && footer.type !== Button ? (footer.props as { children?: unknown }).children : footer
  const list = Array.isArray(inner) ? inner : [inner]

  return list.filter((entry: unknown) => isValidElement(entry) && entry.type === Button) as never
}

const withEntries: AwaitView = {
  ...waiting,
  entries: [{ label: 'Deleted', name: 'a', state: 'done' }, { label: 'Being deleted', name: 'b', state: 'waiting' }, { label: 'Being deleted', name: 'c', state: 'waiting' }],
  progress: '2 of 3 deleted',
}

describe('the progress bar of the waiting window', () => {
  it('counts the entries that are done against all of them, and its aria label is the progress text', () => {
    const done: AwaitView = { ...withEntries, entries: withEntries.entries.map((entry, index) => ({ ...entry, state: index < 2 ? 'done' : 'waiting' })) }
    render(<div>{buildAwaitModalProps(done, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-label')).toBe('2 of 3 deleted')
    expect(bar.getAttribute('aria-valuenow')).toBe('67')
  })

  it('is not shown when the list has no entry', () => {
    render(<div>{buildAwaitModalProps({ ...withEntries, entries: [] }, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('says its note under the list while it waits, and after a stop only the stop note', () => {
    const view: AwaitView = { ...withEntries, note: 'Removed only when none is left.' }
    const first = render(<div>{buildAwaitModalProps(view, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.getByText('Removed only when none is left.')).toBeTruthy()
    first.unmount()
    render(<div>{buildAwaitModalProps({ ...view, note: 'checkout is still being deleted.', phase: 'ended' }, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.getByText('checkout is still being deleted.')).toBeTruthy()
  })

  it('after a stop or a refusal there is no bar: the box says what happened over the list', () => {
    const view: AwaitView = { ...withEntries, message: 'You stopped waiting.', phase: 'ended', tone: 'warning' }
    render(<div>{buildAwaitModalProps(view, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('You stopped waiting.')).toBeTruthy()
    expect(screen.getByText('a')).toBeTruthy()
  })

  it('says its text above the bar', () => {
    render(<div>{buildAwaitModalProps(withEntries, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.getAllByText('2 of 3 deleted').length).toBeGreaterThan(0)
  })
})

describe('the waiting window', () => {
  it('while it waits cannot be left by the X, by Esc or by a click outside', () => {
    const props = buildAwaitModalProps(waiting, { onClose: vi.fn(), onStop: vi.fn() })
    expect(props.closable).toBe(false)
    expect(props.keyboard).toBe(false)
    expect(props.maskClosable).toBe(false)
  })

  it('has one button, the stop button, with the focus, and a click on it stops', () => {
    const onStop = vi.fn()
    const buttons = buttonsOf(buildAwaitModalProps(waiting, { onClose: vi.fn(), onStop }).footer)
    expect(buttons).toHaveLength(1)
    expect(buttons[0].props.autoFocus).toBe(true)
    expect(buttons[0].props.children).toBe('Stop waiting')
    buttons[0].props.onClick?.()
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  it('when the page cannot follow it adds one more button, the check by the person\'s own click', () => {
    const onCheckNow = vi.fn()
    const view: AwaitView = { ...waiting, cannotFollow: { checkLabel: 'Check now', sentence: 'This page cannot follow it.' } }
    const buttons = buttonsOf(buildAwaitModalProps(view, { onCheckNow, onClose: vi.fn(), onStop: vi.fn() }).footer)
    expect(buttons.map((button) => button.props.children)).toEqual(['Check now', 'Stop waiting'])
    buttons[0].props.onClick?.()
    expect(onCheckNow).toHaveBeenCalledTimes(1)
  })

  it('after it ended it can be closed like any window: the X, Esc, a click outside, and one close button', () => {
    const onClose = vi.fn()
    const props = buildAwaitModalProps(ended, { onClose, onStop: vi.fn() })
    expect(props.closable).toBe(true)
    expect(props.keyboard).toBe(true)
    expect(props.maskClosable).toBe(true)
    const buttons = buttonsOf(props.footer)
    expect(buttons).toHaveLength(1)
    buttons[0].props.onClick?.()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('titles itself with the view\'s title and sits above the preview drawer like every gate', () => {
    expect(buildAwaitModalProps(waiting, { onClose: vi.fn(), onStop: vi.fn() }).title).toBe('Waiting')
    expect(buildAwaitModalProps(waiting, { onClose: vi.fn(), onStop: vi.fn() }).zIndex).toBeGreaterThanOrEqual(1100)
  })
})

describe('what the window draws around the entries', () => {
  it('shows the namespace beside the name, so two entries with the same name stay apart', () => {
    const view: AwaitView = { ...withEntries, entries: [{ label: 'Deleted', name: 'billing', namespace: 'shop', state: 'done' }, { label: 'Deleted', name: 'billing', namespace: 'lab', state: 'done' }] }
    render(<div>{buildAwaitModalProps(view, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.getByText('shop', { exact: false }).textContent).toContain('·')
    expect(screen.getAllByText('billing')).toHaveLength(2)
    expect(screen.getByText('lab', { exact: false })).toBeTruthy()
  })

  it('an entry with no namespace shows only its name', () => {
    render(<div>{buildAwaitModalProps(withEntries, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect(screen.queryByText('·', { exact: false })).toBeNull()
  })

  it('keeps the footer off the content by the theme\'s own spacing token, not a pixel value of its own', () => {
    const { container } = render(<div>{buildAwaitModalProps(waiting, { onClose: vi.fn(), onStop: vi.fn() }).footer as ReactNode}</div>)
    const row = container.firstElementChild!.firstElementChild as HTMLElement
    expect(row.style.marginBlockStart).toBe(`${theme.getDesignToken().marginLG}px`)
  })

  it.each([['info', 'info'], ['warning', 'warning'], ['error', 'error']] as const)('the icon beside the title is the %s one', (tone, expected) => {
    const { container } = render(<div>{buildAwaitModalProps({ ...waiting, tone }, { onClose: vi.fn(), onStop: vi.fn() }).icon}</div>)
    expect(container.querySelector(`[data-tone="${expected}"]`)).toBeTruthy()
  })

  it('the bar is in the primary colour while something is left, and green only when everything is done', () => {
    const token = theme.getDesignToken()
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`
    const first = render(<div>{buildAwaitModalProps(withEntries, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    const bg = (first.container.querySelector('.ant-progress-track') as HTMLElement).style.background
    expect(bg).toBe(rgb(token.colorPrimary))
    first.unmount()
    const all: AwaitView = { ...withEntries, entries: withEntries.entries.map((entry) => ({ ...entry, state: 'done' as const })) }
    const second = render(<div>{buildAwaitModalProps(all, { onClose: vi.fn(), onStop: vi.fn() }).content}</div>)
    expect((second.container.querySelector('.ant-progress-track') as HTMLElement).style.background).toBe(rgb(token.colorSuccess))
  })
})
