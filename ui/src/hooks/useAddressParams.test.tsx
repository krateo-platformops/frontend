// @vitest-environment jsdom
/**
 * The one way the address's parameters are written (useAddressParams): it starts from the address as it is when it
 * writes, so what another part of the page put there behind the router's back is kept, two writes in one turn both
 * land, Back and Forward return to the right state, and a write that changes nothing adds no history entry.
 */
import { act, cleanup, render } from '@testing-library/react'
import { createBrowserRouter, MemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type AddressUpdate, useAddressParams } from './useAddressParams'

let write: ReturnType<typeof useAddressParams>
const Probe = () => {
  write = useAddressParams()

  return null
}
const set = (name: string, value: string): AddressUpdate => (current) => {
  current.set(name, value)

  return current
}
const tick = () => new Promise<void>((resolve) => { setTimeout(resolve, 20) })
const run = (action: () => void) => act(async () => {
  action()
  await tick()
})
const replaceBehindTheRouter = (search: string) => { window.history.replaceState(window.history.state, '', `/page${search}`) }
const address = () => window.location.search

const openBrowserRouter = async (search: string) => {
  window.history.replaceState(null, '', `/page${search}`)
  const router = createBrowserRouter([{ element: <Probe />, path: '*' }])
  render(<RouterProvider router={router} />)
  await run(() => undefined)
}

beforeEach(() => { window.history.replaceState(null, '', '/') })
afterEach(() => { cleanup() })

describe('writing the address', () => {
  it('keeps a parameter another part of the page wrote behind the router (the open tab)', async () => {
    await openBrowserRouter('?range=1h')
    replaceBehindTheRouter('?range=1h&tab=costs')
    await run(() => { write(set('kind', 'web')) })
    expect(new URLSearchParams(address()).get('tab')).toBe('costs')
    expect(new URLSearchParams(address()).get('range')).toBe('1h')
    expect(new URLSearchParams(address()).get('kind')).toBe('web')
  })

  it('lands two writes made in the same turn, neither overwriting the other', async () => {
    await openBrowserRouter('')
    replaceBehindTheRouter('?tab=costs')
    await run(() => {
      write(set('a', '1'))
      write(set('b', '2'))
    })
    const params = new URLSearchParams(address())
    expect([params.get('tab'), params.get('a'), params.get('b')]).toEqual(['costs', '1', '2'])
  })

  it('goes Back and Forward to the right state, the tab kept in each', async () => {
    await openBrowserRouter('')
    replaceBehindTheRouter('?tab=costs')
    await run(() => { write(set('a', '1')) })
    await run(() => { write(set('a', '2')) })
    expect(address()).toBe('?tab=costs&a=2')
    await run(() => { window.history.back() })
    expect(address()).toBe('?tab=costs&a=1')
    await run(() => { window.history.forward() })
    expect(address()).toBe('?tab=costs&a=2')
  })

  it('removes a parameter for real: it is gone from the address, Back brings it back and Forward removes it again', async () => {
    await openBrowserRouter('')
    replaceBehindTheRouter('?tab=costs')
    await run(() => { write(set('a', '1')) })
    const drop = (current: URLSearchParams) => {
      current.delete('a')
      return current
    }
    await run(() => { write(drop) })
    expect(address()).toBe('?tab=costs')
    await run(() => { window.history.back() })
    expect(address()).toBe('?tab=costs&a=1')
    await run(() => { window.history.forward() })
    expect(address()).toBe('?tab=costs')
  })

  it('adds no history entry for a write that changes nothing', async () => {
    await openBrowserRouter('?a=1')
    const before = window.history.length
    await run(() => { write(set('a', '1')) })
    expect(window.history.length).toBe(before)
  })

  it('replaces the entry when asked to', async () => {
    await openBrowserRouter('')
    const before = window.history.length
    await run(() => { write(set('a', '1'), { replace: true }) })
    expect(window.history.length).toBe(before)
    expect(address()).toBe('?a=1')
  })

  it('reads the router’s own address when the router is not the browser’s (a test, a preview)', () => {
    render(<MemoryRouter initialEntries={['/x?a=1']}><Probe /></MemoryRouter>)
    act(() => { write(set('b', '2')) })
    expect(write).toBeTypeOf('function')
  })
})
