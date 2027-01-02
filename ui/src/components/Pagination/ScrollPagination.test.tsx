// @vitest-environment jsdom
/**
 * The row under a paginated widget that watches for the end of the list. It is a flex item of whatever holds the widget (a Card's body
 * has an 8px gap), so an EMPTY one left a band under the last entry of every card that held a list. It is drawn only while there is a
 * page to fetch or one loading. A new read of the pages already shown (a live refresh, the read after the stream opens) is not one: it is silent.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ScrollPagination } from './ScrollPagination'

vi.mock('react-intersection-observer', () => ({ useInView: () => ({ inView: false, ref: vi.fn() }) }))

afterEach(cleanup)

const draw = (state: { hasNextPage: boolean; isFetchingNextPage: boolean }) => render(
  <ScrollPagination fetchNextPage={vi.fn()} isFetchingResourcesRefs={false} {...state}>
    <p>the list</p>
  </ScrollPagination>,
).container

describe('ScrollPagination', () => {
  it('with no page left and nothing loading, only the children are drawn', () => {
    expect(draw({ hasNextPage: false, isFetchingNextPage: false }).children).toHaveLength(1)
  })

  it('with a page to fetch, the watching row is there', () => {
    expect(draw({ hasNextPage: true, isFetchingNextPage: false }).children).toHaveLength(2)
  })

  it('while a page loads, the watching row holds the spinner', () => {
    const container = draw({ hasNextPage: false, isFetchingNextPage: true })
    expect(container.children).toHaveLength(2)
    expect(container.querySelector('.ant-spin')).not.toBeNull()
  })
})
