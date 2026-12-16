// @vitest-environment jsdom
/**
 * The navigation's routes carry the page's name in the viewer's language. A language change re-labels the
 * same routes (same paths, same refs), and the menu routes must follow: they name the page on the 404 and
 * forbidden pages, the browser tab, the breadcrumb and the Agentiko strip.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useRoutesContext } from './RoutesContext'
import { RoutesProvider } from './RoutesProvider'

vi.mock('../components/Shell', () => ({ default: () => null }))
vi.mock('../components/WidgetPage', () => ({ default: () => null }))
vi.mock('../pages/Auth/Auth', () => ({ default: () => null }))
vi.mock('../pages/Login', () => ({ default: () => null }))
vi.mock('../pages/Logout', () => ({ default: () => null }))
vi.mock('../pages/Profile', () => ({ default: () => null }))

let context: ReturnType<typeof useRoutesContext> | undefined

const Probe = () => {
  context = useRoutesContext()
  return null
}

const route = (title: string) => ({ endpoint: '/call?x', path: '/compositions', resourceRefId: 'r', title })

const mount = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <RoutesProvider><Probe /></RoutesProvider>
  </QueryClientProvider>,
)

describe('updateMenuRoutes', () => {
  it('takes a new title for the same route, so a language change reaches the pages that name it', () => {
    mount()
    act(() => { context!.updateMenuRoutes([route('Compositions')]) })
    expect(context!.menuRoutes[0].title).toBe('Compositions')
    act(() => { context!.updateMenuRoutes([route('Composition')]) })
    expect(context!.menuRoutes[0].title).toBe('Composition')
  })

  it('keeps the same array when nothing changed, so no render loop starts', () => {
    mount()
    act(() => { context!.updateMenuRoutes([route('Compositions')]) })
    const before = context!.menuRoutes
    act(() => { context!.updateMenuRoutes([route('Compositions')]) })
    expect(context!.menuRoutes).toBe(before)
  })
})
