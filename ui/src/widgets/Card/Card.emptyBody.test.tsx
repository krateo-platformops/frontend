// @vitest-environment jsdom
/**
 * A Card with nothing under its header (no entry, icon, left header or footer) draws no body: an empty body still cost its padding, a
 * strip under the header. One with any of them keeps the body as before.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('../../components/RefChild', () => ({ default: () => <span data-child /> }))

import Card from './Card'

afterEach(() => { cleanup() })

const renderCard = (data: Record<string, unknown>) => render(
  <MemoryRouter>
    <App>
      <Card resourcesRefs={{ items: [] }} uid='c1' widget={{} as never} widgetData={{ extra: 'Failed', items: [], title: 'billing', ...data }} />
    </App>
  </MemoryRouter>,
).container

describe('Card — no body when there is nothing for it', () => {
  it('a header with a title and an extra, and no entry, draws no body', () => {
    const container = renderCard({})
    expect(container.querySelector('.ant-card-head')).not.toBeNull()
    expect(container.querySelector('.ant-card-body')).toBeNull()
  })

  it('an empty items list is the same', () => {
    expect(renderCard({ items: [] }).querySelector('.ant-card-body')).toBeNull()
  })

  it('an entry keeps the body', () => {
    expect(renderCard({ items: [{ resourceRefId: 'row' }] }).querySelector('.ant-card-body')).not.toBeNull()
  })

  it('a footer keeps the body', () => {
    expect(renderCard({ footer: [{ resourceRefId: 'link' }] }).querySelector('.ant-card-body')).not.toBeNull()
  })
})
