// @vitest-environment jsdom
/**
 * A widget that cannot be drawn for a reason only its author can act on says so in plain words, and keeps the
 * technical text under "Details", closed. One that fails for a reason the reader can understand keeps its own sentence.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { WidgetError } from './WidgetStates'

afterEach(cleanup)

describe('WidgetError with technical text', () => {
  it('shows the plain headline and sentence, and the technical text only once Details is opened', () => {
    render(<WidgetError technical='The Form widget has nothing to render' />)

    expect(screen.getByText('This part of the page can’t be shown.')).toBeTruthy()
    expect(screen.getByText('Reload the page. If it stays like this, tell your administrator.')).toBeTruthy()
    expect(screen.queryByText('Error while rendering widget')).toBeNull()
    expect(screen.queryByText(/nothing to render/)).toBeNull()

    fireEvent.click(screen.getByText('Details'))

    expect(screen.getByText('The Form widget has nothing to render')).toBeTruthy()
  })

  it('draws a field named in backticks as code, without the marks', () => {
    const { container } = render(<WidgetError technical='provide a `schema` or `items`' />)
    fireEvent.click(screen.getByText('Details'))

    expect([...container.querySelectorAll('code')].map((node) => node.textContent)).toEqual(['schema', 'items'])
    expect(container.textContent).not.toContain('`')
  })

  it('puts the children inside Details too', () => {
    render(<WidgetError technical='spec'><pre>the widget as written</pre></WidgetError>)

    expect(screen.queryByText('the widget as written')).toBeNull()
    fireEvent.click(screen.getByText('Details'))
    expect(screen.getByText('the widget as written')).toBeTruthy()
  })

  it('without technical text keeps the headline and the sentence it was given', () => {
    render(<WidgetError subtitle='Couldn’t reach the server.' />)

    expect(screen.getByText('Error while rendering widget')).toBeTruthy()
    expect(screen.getByText('Couldn’t reach the server.')).toBeTruthy()
    expect(screen.queryByText('Details')).toBeNull()
  })
})
