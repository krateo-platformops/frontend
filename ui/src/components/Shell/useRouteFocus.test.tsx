// @vitest-environment jsdom
/**
 * Focus after a route change (WCAG 2.4.3): a row's link goes away with its page, and the focus went to
 * `<body>` with it. It belongs on the title of the page that opened, and nowhere else is it touched.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'

import { useRouteFocus } from './useRouteFocus'

let drawTitle: () => void = () => undefined

const Go = ({ label, to }: { label: string; to: string }) => {
  const navigate = useNavigate()
  return <button onClick={() => { void navigate(to) }} type='button'>{label}</button>
}

const Shell = ({ children }: { children: React.ReactNode }) => {
  useRouteFocus(useLocation().pathname)
  return (
    <>
      <nav><Go label='Sidebar: detail' to='/detail' /></nav>
      <main>{children}</main>
    </>
  )
}

const app = (startAt: string, detail: React.ReactNode = <h1>Detail</h1>) => render(
  <MemoryRouter initialEntries={[startAt]}>
    <Shell>
      <Routes>
        <Route element={<Go label='Start' to='/list' />} path='/' />
        <Route element={<><h1>List</h1><Go label='Row' to='/detail' /></>} path='/list' />
        <Route element={detail} path='/detail' />
      </Routes>
    </Shell>
  </MemoryRouter>,
)

/** As a person does: the control has the focus when it is pressed. */
const press = (name: string) => {
  const control = screen.getByRole('button', { name })
  control.focus()
  fireEvent.click(control)
}

describe('useRouteFocus', () => {
  it('opening a page from a row puts the focus on the new page’s title', () => {
    app('/list')
    press('Row')
    const title = screen.getByRole('heading', { level: 1, name: 'Detail' })
    expect(document.activeElement).toBe(title)
    // Not a tab stop: it holds the focus once, and gives the attribute back.
    expect(title.getAttribute('tabindex')).toBe('-1')
    act(() => { title.blur() })
    expect(title.hasAttribute('tabindex')).toBe(false)
  })

  it('waits for a title that is drawn later', async () => {
    const Late = () => {
      const [drawn, setDrawn] = useState(false)
      drawTitle = () => { setDrawn(true) }
      return drawn ? <h1>Late</h1> : <p>Loading</p>
    }
    app('/list', <Late />)
    press('Row')
    expect(document.activeElement).toBe(document.body)
    act(() => { drawTitle() })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Late' })))
  })

  it('stops waiting once the person does something', async () => {
    const Late = () => {
      const [drawn, setDrawn] = useState(false)
      drawTitle = () => { setDrawn(true) }
      return drawn ? <h1>Late</h1> : <p>Loading</p>
    }
    app('/list', <Late />)
    press('Row')
    fireEvent.keyDown(document.body, { key: 'Tab' })
    act(() => { drawTitle() })
    await act(async () => { await Promise.resolve() })
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves the focus where it is when it was not lost: a sidebar entry, a field the page focuses itself', () => {
    app('/list')
    press('Sidebar: detail')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sidebar: detail' }))
  })

  it('a page that focuses its own field keeps it there', () => {
    app('/list', <><h1>Detail</h1><input aria-label='Search' autoFocus /></>)
    press('Row')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search' }))
  })

  it('does nothing on the first page, nor on the start page’s redirect', () => {
    app('/')
    expect(document.activeElement).toBe(document.body)
    press('Start')
    expect(screen.getByRole('heading', { name: 'List' })).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
  })
})
