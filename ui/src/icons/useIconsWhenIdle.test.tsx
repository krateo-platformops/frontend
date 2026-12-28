// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { everyIconLoaded, installIcons, resetIconsForTests } from './registry'
import { useIconsWhenIdle } from './useIconsWhenIdle'

const Probe = () => {
  useIconsWhenIdle()

  return null
}
const wrap = (client: QueryClient, children: ReactNode) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

afterEach(() => { resetIconsForTests() })

describe('useIconsWhenIdle', () => {
  it('fetches the file with every icon once the page has widget reads and none is in flight, with no icon asking for it', async () => {
    installIcons()
    const client = new QueryClient()
    await client.fetchQuery({ queryFn: () => Promise.resolve(1), queryKey: ['widgets', 'a'] })
    render(wrap(client, <Probe />))
    await waitFor(() => { expect(everyIconLoaded()).toBe(true) })
  })

  it('waits while a widget read is in flight, and does not fetch on a page with no widget reads (the sign-in page)', async () => {
    installIcons()
    const client = new QueryClient()
    render(wrap(client, <Probe />))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(everyIconLoaded()).toBe(false)
    let release: () => void = () => undefined
    const slow = () => new Promise<number>((resolve) => {
      release = () => { resolve(1) }
    })
    void client.fetchQuery({ queryFn: slow, queryKey: ['widgets', 'slow'] })
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(everyIconLoaded()).toBe(false)
    release()
    await waitFor(() => { expect(everyIconLoaded()).toBe(true) })
  })
})
