// @vitest-environment jsdom
/**
 * The provider names the close button of every dialog and drawer (antd's own name is the English "Close", outside its locale pack).
 * Naming it must not draw one: a dialog that asks for none keeps none.
 */
import { act, cleanup, render, screen, within } from '@testing-library/react'
// The bare antd Drawer on purpose: what is tested is what the provider does to antd's own default, not one of our drawers.
// eslint-disable-next-line no-restricted-imports
import { Drawer, Modal } from 'antd'
import { useEffect } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { setLocale } from '../i18n/locale'

import { ThemeModeProvider } from './ThemeModeContext'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(async () => {
  cleanup()
  await act(() => setLocale('en'))
})

const buttons = () => within(screen.getByRole('dialog')).queryAllByRole('button')

const DIALOGS = {
  drawer: (closable?: false) => <Drawer closable={closable} open title='A title'>body</Drawer>,
  modal: (closable?: false) => <Modal closable={closable} footer={null} open title='A title'>body</Modal>,
}

const Confirm = () => {
  const [modal, holder] = Modal.useModal()
  useEffect(() => { modal.confirm({ cancelText: 'No', content: 'body', okText: 'Yes', title: 'A title' }) }, [modal])
  return holder
}

describe.each(Object.entries(DIALOGS))('the close button of a %s under ThemeModeProvider', (_name, dialog) => {
  it('is not drawn when closable is false', () => {
    render(<ThemeModeProvider>{dialog(false)}</ThemeModeProvider>)

    expect(buttons()).toHaveLength(0)
  })

  it('is one button, named in the language, and renamed when the language changes', async () => {
    render(<ThemeModeProvider>{dialog()}</ThemeModeProvider>)

    expect(buttons()).toHaveLength(1)
    expect(buttons()[0].getAttribute('aria-label')).toBe('Close')

    await act(() => setLocale('it'))

    expect(buttons()).toHaveLength(1)
    expect(buttons()[0].getAttribute('aria-label')).toBe('Chiudi')
  })
})

describe('a confirmation under ThemeModeProvider', () => {
  it('has its two answers and no close button', async () => {
    render(<ThemeModeProvider><Confirm /></ThemeModeProvider>)

    await screen.findByRole('dialog')

    expect(buttons().map((button) => button.textContent)).toEqual(['No', 'Yes'])
  })
})
