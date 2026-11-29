// @vitest-environment jsdom
/**
 * `headerContext`: the Layout's declared widget for the header's context slot. The Layout resolves
 * its resourceRefId against its own resourcesRefs and hands the endpoint to the shell's header chrome
 * (useHeaderContextEndpoint); it draws nothing itself. No `headerContext`, or one with no matching
 * ref, gives the chrome no endpoint.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useHeaderContextEndpoint } from '../../components/Shell/ShellSlots'
import { setViewportWidth } from '../../test/viewportWidth'
import type { ResourcesRefs } from '../../types/Widget'

import Layout, { type LayoutWidgetData } from './Layout'

const CONTEXT = '/call?resource=flexes&name=header-context&namespace=tenant-a'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

afterEach(cleanup)

const Chrome = () => <p data-testid='endpoint'>{useHeaderContextEndpoint() ?? 'none'}</p>

const resourcesRefs: ResourcesRefs = { items: [{ allowed: true, id: 'ctx', path: CONTEXT, payload: {}, verb: 'GET' }] }

const renderLayout = (data: LayoutWidgetData, refs = resourcesRefs) => {
  setViewportWidth(1440)
  return render(<Layout resourcesRefs={refs} uid='app-shell' widgetData={data} />)
}

// The Layout renders the shell's content slot; the probe is placed there through a nested widget stand-in.
vi.mock('../../components/Shell/ShellSlots', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/Shell/ShellSlots')>()
  return { ...actual, useShellSlots: () => ({ content: <Chrome /> }) }
})

describe('Layout headerContext', () => {
  it('hands the chrome the endpoint its resourcesRefs give the declared id', () => {
    renderLayout({ headerContext: 'ctx' })
    expect(screen.getByTestId('endpoint').textContent).toBe(CONTEXT)
  })

  it('declares none: no endpoint', () => {
    renderLayout({})
    expect(screen.getByTestId('endpoint').textContent).toBe('none')
  })

  it('declares an id the refs do not hold: no endpoint', () => {
    renderLayout({ headerContext: 'ctx' }, { items: [] })
    expect(screen.getByTestId('endpoint').textContent).toBe('none')
  })
})
