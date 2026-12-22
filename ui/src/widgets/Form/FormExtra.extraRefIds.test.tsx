// @vitest-environment jsdom
/**
 * `buttonConfig.extraRefIds`: widgets (Buttons) of their own in the action bar, left of the secondary and primary buttons.
 * The form does not submit for them; a ref that is denied or missing leaves the bar as it was.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { extraEndpointsOf, FormExtra } from './FormExtra'

vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <button data-testid='extra' type='button'>{widgetEndpoint}</button>,
}))

afterEach(cleanup)

const refs = { items: [
  { id: 'check', path: '/call?name=check', verb: 'GET' },
  { id: 'help', path: '/call?name=help', verb: 'GET' },
] } as never

const bar = (endpoints: string[], buttonConfig: Record<string, unknown> = {}) => render(
  <MemoryRouter><FormExtra buttonConfig={{ primary: { label: 'Approve' }, ...buttonConfig }} extraEndpoints={endpoints} /></MemoryRouter>,
)

describe('extraEndpointsOf', () => {
  it('resolves ids through resourcesRefs, in the order given', () => {
    expect(extraEndpointsOf(['help', 'check'], refs, undefined)).toEqual(['/call?name=help', '/call?name=check'])
  })

  it('leaves out a denied ref and an id that names no ref', () => {
    expect(extraEndpointsOf(['check', 'help', 'gone'], refs, ['help'])).toEqual(['/call?name=check'])
  })

  it('is empty without ids', () => {
    expect(extraEndpointsOf(undefined, refs, undefined)).toEqual([])
  })
})

describe('FormExtra with extraEndpoints', () => {
  it('draws one extra left of the secondary and primary buttons', () => {
    bar(['/call?name=check'])
    const names = screen.getAllByRole('button').map((button) => button.textContent)
    expect(names).toEqual(['/call?name=check', 'Reset', 'Approve'])
  })

  it('draws two extras in order', () => {
    bar(['/call?name=a', '/call?name=b'])
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['/call?name=a', '/call?name=b', 'Reset', 'Approve'])
  })

  it('draws no extra when every ref was left out: the bar is as before', () => {
    const { container } = bar([])
    const plain = render(<MemoryRouter><FormExtra buttonConfig={{ primary: { label: 'Approve' } }} /></MemoryRouter>)
    expect(container.innerHTML).toBe(plain.container.innerHTML)
  })

  it('does not submit: an extra is a button of its own, and only the primary is the submit', () => {
    bar(['/call?name=check'])
    expect(screen.getByTestId('extra').getAttribute('type')).toBe('button')
    expect(screen.getAllByRole('button').filter((button) => button.getAttribute('type') === 'submit')).toHaveLength(1)
  })

  it('with primary.block the bar is a column, the extras first, then the secondary and the primary', () => {
    bar(['/call?name=check'], { primary: { block: true, label: 'Approve' } })
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['/call?name=check', 'Reset', 'Approve'])
  })
})
