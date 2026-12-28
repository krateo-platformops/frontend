// @vitest-environment jsdom
/**
 * WHILE A BUILDER'S CODE IS STILL ON ITS WAY. The host and each slot's drawing are fetched when first drawn, so a draft can be
 * handed over, and Publish pressed, before all of it is there. Nothing here is fetched ahead: each file is held until the test
 * lets it go, the host first, the drawing after.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createBlueprintGate } from '../../components/Agentiko/blueprintGate'
import { AGENTIKO_PUBLISH_REQUEST_EVENT, type PublishRequestDetail } from '../../components/Agentiko/previewPublishRequest'
import { heldDraftIdentity } from '../../components/Agentiko/publishCompile'
import { createBroadcastingDraftStore, useDraftFileBuses } from '../../components/Agentiko/useDraftFileBuses'
import { ConfigContext } from '../../context/ConfigContext'
import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { installAntdShims, installScrollShim, listen, seededChart } from '../../pages/BlueprintBuilder/blueprintTestHarness'

import { BuilderRouteHost } from './builderRoutes'

const files = vi.hoisted(() => {
  const gate = () => {
    let open!: () => void
    const passed = new Promise<void>((resolve) => { open = resolve })
    return { open, passed }
  }
  return { drawing: gate(), host: gate() }
})
vi.mock('./BuilderHost', async (original) => {
  await files.host.passed
  return original()
})
vi.mock('../../pages/BlueprintBuilder/blueprintSlots', async (original) => {
  await files.drawing.passed
  return original()
})
// The harness mounts page components, which import the host at once: not here, where the host is the thing held.
vi.mock('../../pages/BlueprintBuilder/BlueprintBuilder', () => ({ default: () => null }))
vi.mock('../../pages/PageBuilder/PageBuilder', () => ({ default: () => null }))
vi.mock('@ant-design/graphs', () => import('../../components/DependencyGraph/flowGraphDouble'))
vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))

beforeAll(() => {
  installAntdShims()
  installScrollShim()
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('nothing is served here'))))
})
afterAll(() => { vi.unstubAllGlobals() })

const headerButtons = () => screen.queryAllByRole('button').map((button) => button.textContent?.trim()).filter((text) => /Publish|Preview|Close/.test(text ?? ''))

describe('a Builder whose code is on its way', () => {
  it('a draft handed over meanwhile is there once, nothing is sent by itself, and the header does not change when the drawing lands', async () => {
    const held: { show: () => void; store: ReturnType<typeof createBroadcastingDraftStore> | null; gate: ReturnType<typeof createBlueprintGate> | null } = { gate: null, show: () => undefined, store: null }
    const Page = () => {
      const [gate] = useState(() => createBlueprintGate())
      const [store] = useState(() => createBroadcastingDraftStore(gate))
      const [builder, setBuilder] = useState(false)
      useDraftFileBuses(store, gate, heldDraftIdentity)
      Object.assign(held, { gate, show: () => setBuilder(true), store })
      return builder ? <BuilderRouteHost name='blueprint-builder' /> : null
    }
    const sent = listen<PublishRequestDetail>(AGENTIKO_PUBLISH_REQUEST_EVENT)
    render(
      <AntdApp>
        <MemoryRouter>
          <ConfigContext.Provider value={{ config: { api: { AUTOPILOT_BLUEPRINT_BUILDER_REPO: 'krateo-blueprints/blueprints' } } } as never}>
            <ThemeModeProvider><Page /></ThemeModeProvider>
          </ConfigContext.Provider>
        </MemoryRouter>
      </AntdApp>,
    )

    // The page is opened, its host still on the way, and only then is the draft handed over.
    act(() => { held.show() })
    expect(document.querySelector('[data-widget-renderer]')).toBeTruthy()
    act(() => { held.store?.set(seededChart('orders'), 'blueprint') })
    act(() => { held.gate?.recordPreview('orders') })
    expect(headerButtons()).toEqual([])
    const files0 = held.store?.get()?.files

    await act(async () => {
      files.host.open()
      await Promise.resolve()
    })
    // The host is there, the drawing is not: the draft it missed the handing over of is on screen, with its actions.
    await waitFor(() => expect(headerButtons().join()).toMatch(/Publish/))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('orders')
    expect(sent.seen).toEqual([])

    // Publish pressed before the drawing is there asks once, as it does after.
    const publish = screen.getAllByRole('button').find((button) => /Publish/.test(button.textContent ?? ''))
    act(() => { fireEvent.click(publish as HTMLElement) })
    expect(sent.seen).toHaveLength(1)
    const before = headerButtons()

    await act(async () => {
      files.drawing.open()
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByRole('region', { name: 'Add' })).toBeTruthy())
    expect(headerButtons()).toEqual(before)
    expect(sent.seen).toHaveLength(1)
    expect(held.store?.get()?.files).toEqual(files0)
    sent.stop()
  })
})
