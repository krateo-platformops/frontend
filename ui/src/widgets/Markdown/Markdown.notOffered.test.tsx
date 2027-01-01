// @vitest-environment jsdom
/** Markdown `hideWhenFormNotOffered`: a line that belongs to a Form goes while that Form is not offered; without the field the text stays. */
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { setFormNotOffered } from '../Form/resultPhase'

import Markdown, { type MarkdownWidgetData } from './Markdown'

afterEach(() => {
  act(() => { setFormNotOffered('f1', false) })
  cleanup()
})

const LINE = 'Already asked? [Get a new link](/public/confirm)'
const draw = (widgetData: MarkdownWidgetData) =>
  render(<MemoryRouter><Markdown resourcesRefs={{ items: [] }} uid='m1' widget={{} as never} widgetData={widgetData} /></MemoryRouter>).container

describe('Markdown hideWhenFormNotOffered', () => {
  it('goes while a Form is not offered, and comes back with it', () => {
    const container = draw({ hideWhenFormNotOffered: true, markdown: LINE })
    expect(container.textContent).toContain('Get a new link')
    act(() => { setFormNotOffered('f1', true) })
    expect(container.innerHTML).toBe('')
    act(() => { setFormNotOffered('f1', false) })
    expect(container.textContent).toContain('Get a new link')
  })

  it('without the field the text stays', () => {
    const container = draw({ markdown: LINE })
    act(() => { setFormNotOffered('f1', true) })
    expect(container.textContent).toContain('Get a new link')
  })
})
