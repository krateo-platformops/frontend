// @vitest-environment jsdom
/** Redo: an edit that was undone can be made again, until a new edit takes its place. */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { createBlueprintDraftStore } from './blueprintDraftStore'
import { draftHistory } from './draftHistory'
import { emitDraftRedo, emitDraftUndo } from './previewDraftUndo'
import { emitFileAdd } from './previewFileAdd'
import { emitFileEdit } from './previewFileEdit'
import { useDraftFileBuses } from './useDraftFileBuses'

afterEach(cleanup)

it('makes the undone edit again, and a new edit ends it', () => {
  const store = createBlueprintDraftStore()
  store.set({ 'Chart.yaml': 'apiVersion: v2\nname: nginx-demo\nversion: 0.1.0\n', 'values.schema.json': '{"type":"object"}' }, 'blueprint')
  const gate = { forget: vi.fn(), recordPreview: vi.fn() }
  const Host = () => {
    useDraftFileBuses(store, gate, () => 'nginx-demo')
    return null
  }
  render(<Host />)
  draftHistory.clear()
  const schema = () => store.get()?.files['values.schema.json']
  const first = schema()
  const edited = JSON.stringify({ properties: { resources: { default: { limits: { cpu: '100m' } }, type: 'object' } }, type: 'object' })

  act(() => { emitFileEdit({ content: edited, path: 'values.schema.json' }) })
  act(() => { emitDraftUndo() })
  expect(schema()).toBe(first)
  expect(draftHistory.redoDepth()).toBe(1)

  gate.forget.mockClear()
  act(() => { emitDraftRedo() })
  expect(schema()).toBe(edited)
  expect(gate.forget).toHaveBeenCalledWith('nginx-demo')
  expect([draftHistory.depth(), draftHistory.redoDepth()]).toEqual([1, 0])

  act(() => { emitDraftUndo() })
  act(() => { emitFileAdd({ content: 'apiVersion: v1\nkind: Service\n', path: 'templates/service.yaml' }) })
  expect(draftHistory.redoDepth()).toBe(0)
  act(() => { emitDraftRedo() })
  expect(store.get()?.files['templates/service.yaml']).toBeDefined()
})
