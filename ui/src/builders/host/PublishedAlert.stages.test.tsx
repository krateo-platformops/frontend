// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import * as state from '../../components/Agentiko/changeRequestState'
import { ConfigContext } from '../../context/ConfigContext'

import PublishedAlert from './PublishedAlert'
import { recallPublished, rememberPublished } from './publishedMemory'

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
  vi.stubGlobal('ResizeObserver', class { disconnect() { /* none */ } observe() { /* none */ } unobserve() { /* none */ } })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

const config = { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, params: { FRONTEND_NAMESPACE: 'krateo-system' } }
const claim = { namespace: 'demo', publishName: 'publish-demo' }
const answer = { claim, deepLink: 'https://git.example.com/acme/demo/compare/main...builder/demo', denial: null }
const json = (object: unknown) => new Response(JSON.stringify(object), { status: 200 })
const gone = () => new Response('{}', { status: 404 })

/** The objects the platform serves, by the name asked for: a map from `resource/name` to the object (or absent = 404). */
const serve = (objects: Record<string, unknown>) => vi.stubGlobal('fetch', vi.fn((url: string) => {
  const query = new URL(url).searchParams
  const key = `${query.get('resource')}/${query.get('name')}`
  return Promise.resolve(key in objects ? json(objects[key]) : gone())
}))

const compdef = { status: { conditions: [{ status: 'True', type: 'Ready' }], managed: { group: 'composition.krateo.io', resource: 'builderpublishes', storedVersions: ['v1-0-0'], version: 'v1-0-0' } } }
const ready = { status: { conditions: [{ status: 'True', type: 'Ready' }] } }
const lr = (fileName: string, synced: 'True' | 'False', message = '') => ({ spec: { fromResource: { fileName }, toRepo: { path: '/' } }, status: { conditions: [{ message, status: synced, type: 'Synced' }, ...(synced === 'True' ? [{ status: 'True', type: 'Ready' }] : [])] } })

const draw = () => render(
  <MemoryRouter>
    <ConfigContext.Provider value={{ config } as never}>
      <PublishedAlert delays={{ first: 5, max: 20 }} draftKind='blueprint' onClose={() => undefined} published={answer} />
    </ConfigContext.Provider>
  </MemoryRouter>,
)

const stageTexts = () => within(screen.getByTestId('builder-publish-stages')).getByRole('list').textContent ?? ''

describe('PublishedAlert: the four stages, read from the objects', () => {
  it('shows every stage done and the change request open, from the objects alone', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('open')
    serve({
      'builderpublishes/publish-demo': ready,
      'compositiondefinitions/builder-publish': compdef,
      'localresources/publish-demo-000': lr('Chart.yaml', 'True'),
      'localresources/publish-demo-001': lr('values.yaml', 'True'),
      'pullrequests/publish-demo-pr': { status: { state: 'open' } },
      'repositories/publish-demo-repo': { status: { default_branch: 'main' } },
    })
    draw()
    await waitFor(() => { expect(stageTexts()).toContain('Open, waiting for review and merge.') })
    const text = stageTexts()
    expect(text).toContain('Step 1 ✓')
    expect(text).toContain('Recorded and prepared.')
    expect(text).toContain('The repository is ready.')
    expect(text).toContain('2 files committed.')
  })

  it('names the git host’s own reason when the repository is stuck, and the later stages wait', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('unknown')
    serve({
      'builderpublishes/publish-demo': ready,
      'compositiondefinitions/builder-publish': compdef,
      'repositories/publish-demo-repo': { status: { conditions: [{ message: 'name already exists on this organization', status: 'False', type: 'Ready' }] } },
    })
    draw()
    await waitFor(() => { expect(stageTexts()).toContain('name already exists on this organization') })
    expect(stageTexts()).not.toContain('2 files committed.')
  })

  it('names the failed file and its reason', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('unknown')
    serve({
      'builderpublishes/publish-demo': ready,
      'compositiondefinitions/builder-publish': compdef,
      'localresources/publish-demo-000': lr('Chart.yaml', 'True'),
      'localresources/publish-demo-001': lr('values.yaml', 'False', 'branch is protected'),
      'repositories/publish-demo-repo': { status: { default_branch: 'main' } },
    })
    draw()
    await waitFor(() => { expect(stageTexts()).toContain('branch is protected') })
  })

  const alertClass = () => document.querySelector('.ant-alert')?.className ?? ''

  it('the headline and colour follow the stages: running is blue and not Published, stopped is red', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('unknown')
    serve({ 'builderpublishes/publish-demo': ready, 'compositiondefinitions/builder-publish': compdef, 'repositories/publish-demo-repo': { status: { conditions: [] } } })
    draw()
    await waitFor(() => { expect(screen.getByText('Publishing: Repository')).toBeTruthy() })
    expect(alertClass()).toContain('ant-alert-info')
    expect(screen.queryByText('Published — the change request is open for review.')).toBeNull()
    cleanup()
    serve({ 'builderpublishes/publish-demo': ready, 'compositiondefinitions/builder-publish': compdef, 'repositories/publish-demo-repo': { status: { conditions: [{ message: 'name already exists', status: 'False', type: 'Ready' }] } } })
    draw()
    await waitFor(() => { expect(screen.getByText('Publishing stopped at: Repository')).toBeTruthy() })
    expect(alertClass()).toContain('ant-alert-error')
  })

  it('CONTROL: Published and green only once the change request is really open', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('open')
    serve({
      'builderpublishes/publish-demo': ready,
      'compositiondefinitions/builder-publish': compdef,
      'localresources/publish-demo-000': lr('Chart.yaml', 'True'),
      'pullrequests/publish-demo-pr': { status: { state: 'open' } },
      'repositories/publish-demo-repo': { status: { default_branch: 'main' } },
    })
    draw()
    await waitFor(() => { expect(screen.getByText('Published — the change request is open for review.')).toBeTruthy() })
    expect(alertClass()).toContain('ant-alert-success')
  })

  it('the Open change request button sits under the stages, not beside the text', async () => {
    vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('open')
    serve({ 'builderpublishes/publish-demo': ready, 'compositiondefinitions/builder-publish': compdef })
    draw()
    const link = await screen.findByRole('link', { name: 'Open change request' })
    expect(link.closest('.ant-alert-description')).not.toBeNull()
    expect(document.querySelector('.ant-alert-action')).toBeNull()
  })

  it('CONTROL: no stages are read for a refusal', () => {
    serve({})
    render(
      <MemoryRouter>
        <ConfigContext.Provider value={{ config } as never}>
          <PublishedAlert draftKind='blueprint' onClose={() => undefined} published={{ claim, deepLink: null, denial: 'Not published.' }} />
        </ConfigContext.Provider>
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('builder-publish-stages')).toBeNull()
  })
})

const signIn = (username: string) => localStorage.setItem('K_user', JSON.stringify({ user: { username } }))

describe('which publish the alert is about survives a reload and a new tab', () => {
  beforeEach(() => { signIn('ann') })
  it('remembers the coordinates only, never a status, and forgets them on close', () => {
    rememberPublished('blueprint', answer)
    expect(recallPublished('blueprint')).toEqual(answer)
    expect(Object.keys(JSON.parse(localStorage.getItem('krateo.published.ann.blueprint') ?? '{}') as object).sort()).toEqual(['claim', 'deepLink'])
    rememberPublished('blueprint', null)
    expect(recallPublished('blueprint')).toBeNull()
  })

  it('another person on the same browser does not see it, and the first sees it again on returning', () => {
    rememberPublished('blueprint', answer)
    signIn('bob')
    expect(recallPublished('blueprint')).toBeNull()
    rememberPublished('blueprint', null)
    signIn('ann')
    expect(recallPublished('blueprint')).toEqual(answer)
  })

  it('CONTROL: with nobody signed in nothing is remembered', () => {
    localStorage.removeItem('K_user')
    rememberPublished('blueprint', answer)
    expect(localStorage.length).toBe(0)
    expect(recallPublished('blueprint')).toBeNull()
  })

  it('CONTROL: a refusal is not remembered, and one kind does not read another kind’s publish', () => {
    rememberPublished('blueprint', { claim, deepLink: null, denial: 'Not published.' })
    expect(recallPublished('blueprint')).toBeNull()
    rememberPublished('blueprint', answer)
    expect(recallPublished('page')).toBeNull()
  })
})
