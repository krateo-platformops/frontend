// @vitest-environment jsdom
/**
 * A failed sign-in is said above Username, where the page is read from the top, not under Password.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import LoginForm from './LoginForm'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

afterEach(cleanup)

const basic = { kind: 'basic', name: '', path: '/basic/login' } as const

describe('LoginForm failed attempt', () => {
  it('draws the alert above the Username field', () => {
    render(<LoginForm alert={{ attempt: 1, method: basic, retype: true, text: 'Check them and try again.', title: 'Wrong username or password' }} isLoading={false} method={basic} onSubmit={vi.fn()} />)
    const alert = screen.getByRole('alert')
    const username = screen.getByLabelText('Username')
    expect(alert.compareDocumentPosition(username) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
