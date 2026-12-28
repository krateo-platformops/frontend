// @vitest-environment jsdom
/**
 * The Reset of a Form with no field to reset is greyed, with its reason (today it can be clicked and does nothing). A Cancel (navigateTo,
 * closesDialog) is not a Reset and is never greyed by it.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import en from '../../i18n/en.json'
import it_ from '../../i18n/it.json'

import { FormExtra } from './FormExtra'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div>widget</div> }))

afterEach(cleanup)

const bar = (props: Record<string, unknown>, secondary: Record<string, unknown> = {}) =>
  render(<MemoryRouter><FormExtra buttonConfig={{ primary: { label: 'Save' }, secondary: { label: 'Reset', ...secondary } }} {...props} /></MemoryRouter>)

describe('Reset with nothing to reset', () => {
  it('is greyed, and its reason is in the catalog in both languages', () => {
    bar({ nothingToReset: true })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reset' }).disabled).toBe(true)
    expect(Object.keys(en)).toContain('app.widgets.form.reset-nothing')
    expect(Object.keys(it_)).toContain('app.widgets.form.reset-nothing')
  })

  it('is not greyed when the form has a field to reset', () => {
    bar({ nothingToReset: false })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reset' }).disabled).toBe(false)
  })

  it('is not greyed by default (a caller that does not say keeps the old behaviour)', () => {
    bar({})
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reset' }).disabled).toBe(false)
  })

  it('a Cancel that navigates is not a Reset: it stays usable on a form with no field', () => {
    bar({ nothingToReset: true }, { label: 'Cancel', navigateTo: '/agents' })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(false)
  })
})
