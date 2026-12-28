// @vitest-environment jsdom
/**
 * A BUILDER'S DRAFT THAT IS NOT STORED YET IS UNSAVED WORK, as a changed form is: the tab does not reload itself over it for a
 * missing file, and the browser asks before it is closed or reloaded. Stored means its record landed with these files.
 */
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { reloadOnceOnStaleChunk } from '../../utils/staleChunkReload'

import type { BlueprintDraftHeld } from './blueprintDraftStore'
import type { SandboxWriter } from './blueprintRenderSandbox'
import { DRAFT_RECORD_VERSION } from './draftRecord'
import { createDraftAutosave, useDraftAutosave } from './useDraftAutosave'

const missing = () => new TypeError('Failed to fetch dynamically imported module: https://p/assets/BuilderHost-abc.js')
const held = (version: string): BlueprintDraftHeld => ({ bytes: 1, files: { 'Chart.yaml': `name: demo\nversion: ${version}\n` }, kind: 'blueprint' })
const writerAnswering = (ok: boolean) => ({
  handleActionSet: vi.fn(() => Promise.resolve([{ message: '', ok, status: ok ? 201 : 500 }])),
  sandboxNamespace: 'sandbox',
}) as unknown as SandboxWriter
const closingIsAsked = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('an unstored Builder draft is unsaved work', () => {
  let reload: ReturnType<typeof vi.fn>
  beforeEach(() => {
    window.sessionStorage.clear()
    reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(console, 'info').mockImplementation(() => { /* silenced */ })
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const mounted = (writer: SandboxWriter | undefined) => {
    const autosave = createDraftAutosave({ debounceMs: 60_000, username: () => 'ada' })
    renderHook(() => { useDraftAutosave(autosave, writer) })
    return autosave
  }
  const refused = () => {
    expect(reloadOnceOnStaleChunk(missing())).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    expect(closingIsAsked()).toBe(true)
  }
  const free = () => {
    expect(closingIsAsked()).toBe(false)
    expect(reloadOnceOnStaleChunk(missing())).toBe(true)
  }

  it('with nowhere to store it (no sandbox)', () => {
    const autosave = mounted(undefined)
    act(() => { autosave.onHeldChange(held('0.1.0')) })
    refused()
  })

  it('before the autosave has written it', () => {
    const autosave = mounted(writerAnswering(true))
    act(() => { autosave.onHeldChange(held('0.1.0')) })
    refused()
  })

  it('once it is written there is nothing to lose, until the next edit', async () => {
    const autosave = mounted(writerAnswering(true))
    act(() => { autosave.onHeldChange(held('0.1.0')) })
    await act(() => autosave.flush())
    free()
    window.sessionStorage.clear()
    reload.mockClear()
    act(() => { autosave.onHeldChange(held('0.2.0')) })
    refused()
  })

  it('a STORED draft opened from the drafts list does not make the browser ask', () => {
    const autosave = mounted(writerAnswering(true))
    const draft = held('0.1.0')
    autosave.seedFromRecord({ files: draft.files, kind: 'blueprint', name: 'demo', state: 'open', updatedAt: '2026-01-01T00:00:00Z', version: DRAFT_RECORD_VERSION })
    act(() => { autosave.onHeldChange(draft) })
    free()
  })

  it('when the write was refused', async () => {
    const autosave = mounted(writerAnswering(false))
    act(() => { autosave.onHeldChange(held('0.1.0')) })
    await act(() => autosave.flush())
    refused()
  })

  it('a closed draft, or none, holds nothing', () => {
    const autosave = mounted(undefined)
    free()
    window.sessionStorage.clear()
    act(() => { autosave.onHeldChange(held('0.1.0')) })
    act(() => { autosave.onHeldChange(null) })
    free()
  })
})
