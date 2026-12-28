// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n/i18n'

import ReasonNote from './ReasonNote'

beforeAll(() => { void i18n.changeLanguage('en') })

describe('ReasonNote with a way to ask again', () => {
  it('shows Try again beside the control and calls it', () => {
    const retry = vi.fn()
    render(<ReasonNote reason='The service is not answering.' retry={retry}><button disabled type='button'>Send</button></ReasonNote>)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy()
  })

  it('has no Try again without one, or without a reason', () => {
    const { rerender } = render(<ReasonNote reason='No.'><button disabled type='button'>Send</button></ReasonNote>)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    rerender(<ReasonNote retry={vi.fn()}><button type='button'>Send</button></ReasonNote>)
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })
})
