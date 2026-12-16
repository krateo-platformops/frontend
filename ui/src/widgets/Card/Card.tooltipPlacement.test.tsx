// @vitest-environment jsdom
/**
 * The `tooltip` question mark stands directly after the card's title (inside the title block), for every card; at the right of
 * the header only `extra` and `extraRefId` stay. A card with no title has nothing to stand after, so it keeps the mark in the extra.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))

import Card from './Card'
import type { CardWidgetData } from './Card'

afterEach(() => { cleanup() })

const renderCard = (data: Partial<CardWidgetData>) => {
  const { container } = render(
    <MemoryRouter>
      <App>
        <Card resourcesRefs={{ items: [] }} uid='c1' widget={{} as never} widgetData={{ items: [], ...data }} />
      </App>
    </MemoryRouter>,
  )
  return container
}

const mark = 'button[aria-label]'

describe('the card tooltip question mark', () => {
  it('stands inside the title block, after the title text, and not in the extra', () => {
    const card = renderCard({ extra: '0 of 4 done', title: 'Get started', tooltip: 'Four steps' })
    const title = card.querySelector('.ant-card-head-title')!
    expect(title.querySelector(mark), 'in the title').not.toBeNull()
    expect(card.querySelector('.ant-card-extra')!.querySelector(mark), 'not in the extra').toBeNull()
    const [text, help] = [title.querySelector('[class*="_text_"]')!, title.querySelector(mark)!]
    expect(text.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING, 'after the title text').toBeTruthy()
  })

  it('stays in the extra when the card has no title', () => {
    const card = renderCard({ extra: 'note', tooltip: 'Four steps' })
    expect(card.querySelector('.ant-card-extra')!.querySelector(mark)).not.toBeNull()
  })

  it('draws no extra at all for a titled card whose only header content is the mark', () => {
    const card = renderCard({ title: 'Get started', tooltip: 'Four steps' })
    expect(card.querySelector('.ant-card-extra')).toBeNull()
  })
})
