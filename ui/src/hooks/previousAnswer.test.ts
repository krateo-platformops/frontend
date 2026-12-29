import { describe, expect, it } from 'vitest'

import { keepsPreviousAnswer, type PreviousRead } from './previousAnswer'

const read = (over: Partial<PreviousRead> & { extras?: string; page?: number; endpoint?: string } = {}): PreviousRead => ({
  meta: { addressScope: 'scope' },
  queryKey: ['widgets', over.endpoint ?? '/call?name=a', over.extras ?? '{"view":"day"}', ...(over.page ? [over.page] : [])],
  state: { status: 'success' },
  ...over,
})
const next = ['widgets', '/call?name=a', '{"view":"month"}']

describe('keepsPreviousAnswer', () => {
  it('keeps the answer when only the address selection changed', () => {
    expect(keepsPreviousAnswer(read(), next, 'scope')).toBe(true)
  })
  it.each([
    ['there is no previous read', undefined],
    ['the previous read failed since', read({ state: { status: 'error' } })],
    ['the route, the person or another input differs', read({ meta: { addressScope: 'other' } })],
    ['it is another widget', read({ endpoint: '/call?name=b' })],
    ['it is another server page', read({ page: 2 })],
    ['the address selection is the same', read({ extras: '{"view":"month"}' })],
  ])('does not keep it when %s', (_name, previous) => {
    expect(keepsPreviousAnswer(previous, next, 'scope')).toBe(false)
  })
})
