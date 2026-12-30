// @vitest-environment jsdom
/**
 * `maxCount` is what is sent, not only what the list shows (#1541): antd's own `maxCount` shortens the list and still sends every file.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Upload, { type UploadWidgetData } from './Upload'

const sent = vi.hoisted(() => ({ files: [] as string[] }))

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow' } } }) }))
vi.mock('../../transport/widgetTransport', () => ({
  signInToAct: () => 'sign in',
  useWidgetTransport: () => ({ session: { getAccessToken: () => 'token' }, writes: true }),
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ notification: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }) }))

class FakeRequest {
  upload = {}
  open() { return undefined }
  setRequestHeader() { return undefined }
  send(body: FormData) { sent.files.push((body.get('file') as File).name) }
}

beforeEach(() => {
  sent.files = []
  vi.stubGlobal('XMLHttpRequest', FakeRequest)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const choose = (container: HTMLElement, names: string[]) => {
  const input = container.querySelector('input[type="file"]')!
  fireEvent.change(input, { target: { files: names.map((name) => new File(['x'], name, { type: 'text/plain' })) } })
}
const mount = (widgetData: Partial<UploadWidgetData>) => render(
  <Upload
    resourcesRefs={{ items: [{ allowed: true, id: 'target', path: '/call', payload: {}, verb: 'POST' }] }}
    uid='u'
    widgetData={{ multiple: true, resourceRefId: 'target', ...widgetData }}
  />,
)
const settle = () => new Promise((resolve) => { setTimeout(resolve, 50) })

describe('Upload with maxCount', () => {
  it('sends one file of three chosen with `maxCount: 1`: the one the list shows', async () => {
    const { container } = mount({ maxCount: 1 })
    choose(container, ['a.txt', 'b.txt', 'c.txt'])
    await waitFor(() => { expect(sent.files).toEqual(['c.txt']) })
    await settle()
    expect(sent.files).toEqual(['c.txt'])
  })
  it('sends two of three with `maxCount: 2`', async () => {
    const { container } = mount({ maxCount: 2 })
    choose(container, ['a.txt', 'b.txt', 'c.txt'])
    await waitFor(() => { expect(sent.files).toEqual(['b.txt', 'c.txt']) })
  })
  it('sends every file chosen without a `maxCount`', async () => {
    const { container } = mount({})
    choose(container, ['a.txt', 'b.txt', 'c.txt'])
    await waitFor(() => { expect(sent.files).toEqual(['a.txt', 'b.txt', 'c.txt']) })
  })
})
