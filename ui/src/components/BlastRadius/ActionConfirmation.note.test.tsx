// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { buildConfirmModalProps } from '../../hooks/confirmModalProps'
import type { RestActionConfirmation } from '../../types/Widget'

/**
 * Three optional words of a confirmation: `note` (a line below the alert), `okDisabledReason` (the OK button stays locked and says why)
 * and `tone` on an alert item (the colour of its tag, always beside the tag's word). Absent, every confirmation is exactly what it was.
 */

const noop = () => undefined
const renderContent = (content: ReactNode) => render(<ThemeModeProvider>{content}</ThemeModeProvider>)
const base: RestActionConfirmation = {
  alert: { items: [{ label: 'a', tag: 'Ready' }], message: 'Two things were found.', type: 'warning' },
  message: 'This removes it.',
  okLabel: 'Remove',
  title: 'Remove it?',
}

describe('confirmation note — a line below the alert', () => {
  afterEach(cleanup)

  it('draws the note after the alert', () => {
    const props = buildConfirmModalProps(undefined, noop, noop, { ...base, note: 'If there are more, they stay.' })
    renderContent(<>{props.content}</>)
    const alert = screen.getByTestId('action-confirmation-alert')
    const note = screen.getByTestId('action-confirmation-note')
    expect(note.textContent).toBe('If there are more, they stay.')
    expect(alert.compareDocumentPosition(note) % (Node.DOCUMENT_POSITION_FOLLOWING * 2) >= Node.DOCUMENT_POSITION_FOLLOWING).toBe(true)
  })

  it('draws it with no alert too, after the message', () => {
    const props = buildConfirmModalProps(undefined, noop, noop, { message: 'This removes it.', note: 'A note.', okLabel: 'Remove', title: 'Remove it?' })
    renderContent(<>{props.content}</>)
    expect(screen.getByTestId('action-confirmation-note').textContent).toBe('A note.')
  })

  it('CONTROL: without a note, or with an empty one, nothing is drawn', () => {
    for (const note of [undefined, '']) {
      const props = buildConfirmModalProps(undefined, noop, noop, { ...base, ...(note === undefined ? {} : { note }) })
      renderContent(<>{props.content}</>)
      expect(screen.queryByTestId('action-confirmation-note')).toBeNull()
      cleanup()
    }
  })
})

describe('confirmation okDisabledReason — the OK button stays locked and says why', () => {
  afterEach(cleanup)

  it('locks OK, names the reason as its tooltip, and OK does nothing', async () => {
    const onOk = vi.fn()
    const props = buildConfirmModalProps(undefined, onOk, noop, { ...base, okDisabledReason: 'You can’t delete two of them.' })
    expect(props.okButtonProps).toMatchObject({ disabled: true, title: 'You can’t delete two of them.' })
    await expect(Promise.resolve(props.onOk?.())).rejects.toBeDefined()
    expect(onOk).not.toHaveBeenCalled()
  })

  it('says the reason on screen, tied to the button for a screen reader', () => {
    const props = buildConfirmModalProps(undefined, noop, noop, { ...base, okDisabledReason: 'You can’t delete two of them.' })
    renderContent(<>{props.content}</>)
    const reason = screen.getByTestId('action-confirmation-ok-reason')
    expect(reason.textContent).toBe('You can’t delete two of them.')
    expect(props.okButtonProps?.['aria-describedby' as keyof typeof props.okButtonProps]).toBe(reason.id)
  })

  it('does not say it a second time when the same sentence already stands in the window', () => {
    const same = 'Two things were found.'
    const props = buildConfirmModalProps(undefined, noop, noop, { ...base, okDisabledReason: same })
    renderContent(<>{props.content}</>)
    expect(screen.getAllByText(same)).toHaveLength(1)
    expect(screen.queryByTestId('action-confirmation-ok-reason')).toBeNull()
    expect(props.okButtonProps).toMatchObject({ disabled: true, title: same })
  })

  it('CONTROL: absent, empty or blank, OK is exactly as without the field', () => {
    const plain = buildConfirmModalProps(undefined, noop, noop, base)
    for (const okDisabledReason of ['', '   ']) {
      const props = buildConfirmModalProps(undefined, noop, noop, { ...base, okDisabledReason })
      expect(props.okButtonProps).toEqual(plain.okButtonProps)
      renderContent(<>{props.content}</>)
      expect(screen.queryByTestId('action-confirmation-ok-reason')).toBeNull()
      cleanup()
    }
  })

  it('stays locked with a typed name too, even when the name matches: either gate keeps OK off', () => {
    const props = buildConfirmModalProps(undefined, noop, noop, { ...base, okDisabledReason: 'No.' }, undefined, undefined, { expected: 'x', value: 'x' })
    expect(props.okButtonProps).toMatchObject({ disabled: true })
  })
})

describe('alert item tone — the colour of its tag, beside the tag\'s word', () => {
  afterEach(cleanup)

  const draw = (tone: string | undefined, tag: string | undefined) => {
    const props = buildConfirmModalProps(undefined, noop, noop, { ...base, alert: { ...base.alert!, items: [{ label: 'a', ...(tag ? { tag } : {}), ...(tone ? { tone: tone as never } : {}) }] } })
    renderContent(<>{props.content}</>)
  }

  it.each([['success', 'ant-tag-success'], ['warning', 'ant-tag-warning'], ['error', 'ant-tag-error']])('%s colours the tag', (tone, cls) => {
    draw(tone, 'Word')
    expect(screen.getByText('Word').closest('.ant-tag')?.className).toContain(cls)
  })

  it('default, an unknown word and no tone all draw the plain tag, never a crash', () => {
    for (const tone of ['default', 'bogus', undefined]) {
      draw(tone, 'Word')
      const tag = screen.getByText('Word').closest('.ant-tag')
      expect(tag).not.toBeNull()
      expect(tag?.className).not.toMatch(/ant-tag-(success|warning|error)/)
      cleanup()
    }
  })

  it('a tone without a word draws no colour on its own', () => {
    draw('error', undefined)
    expect(document.querySelector('.ant-tag')).toBeNull()
  })
})
