// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Config } from '../../context/ConfigContext'

import {
  allResolved,
  describePublish,
  fetchLocalResourceStatuses,
  heldPathOf,
  localResourceName,
  pendingStatuses,
  publishStages,
  publishVerdict,
  readChangeRequest,
  readClaim,
  readLocalResource,
  readLocalResourceCondition,
  readRepository,
  repositoryName,
  resumePublishTracking,
  stagesSettled,
  summarizePublishStatus,
  trackPublishStatus,
  type LocalResourceStatus,
  type PublishProgress,
  type StageReads,
  type ReadResult,
} from './builderPublishStatus'
import { loadTracking } from './builderPublishTracking'
import type { AgentikoMessage } from './types'

const ok = (object: unknown): ReadResult => ({ kind: 'ok', object })
const cond = (type: string, status: string, extra: Record<string, string> = {}) => ({ status: { conditions: [{ status, type, ...extra }] } })
/** The object with Ready True beside what it already says: the file is published. */
const written = (object: ReturnType<typeof cond>) => ({ status: { conditions: [...object.status.conditions, { status: 'True', type: 'Ready' }] } })
const target = { branch: 'builder/claude-api', owner: 'krateo-blueprints', repo: 'claude-api' }

describe('names mirror the chart', () => {
  it('LocalResource name is <name>-%03d, trunc 63, trimSuffix "-"', () => {
    expect(localResourceName('publish-sock-shop', 0)).toBe('publish-sock-shop-000')
    expect(localResourceName('publish-sock-shop', 42)).toBe('publish-sock-shop-042')
    // 8 + 54 chars, then "-007" would be 66: cut at 63 leaves a trailing "-", which the chart trims.
    expect(localResourceName(`publish-${'a'.repeat(54)}`, 7)).toBe(`publish-${'a'.repeat(54)}`)
    // a name whose cut lands mid-suffix keeps the first 63 characters
    expect(localResourceName('a'.repeat(62), 5)).toBe('a'.repeat(62))
    expect(localResourceName('a'.repeat(60), 5)).toBe(`${'a'.repeat(60)}-00`)
  })

  it('Repository name is <name>-repo, trunc 63, trimSuffix "-"', () => {
    expect(repositoryName('publish-claude-api')).toBe('publish-claude-api-repo')
    expect(repositoryName('a'.repeat(60))).toBe(`${'a'.repeat(60)}-re`)
    expect(repositoryName('a'.repeat(62))).toBe('a'.repeat(62))
  })
})

describe('readClaim', () => {
  it('404 right after the POST is "registering"; 404 once it was seen is "gone"', () => {
    expect(readClaim({ kind: 'not-found' }, false)).toEqual({ kind: 'registering' })
    expect(readClaim({ kind: 'not-found' }, true)).toEqual({ kind: 'gone' })
  })
  it('403 is "forbidden" and a 5xx is "unreadable" — neither is pending', () => {
    expect(readClaim({ kind: 'forbidden' }, false)).toEqual({ kind: 'forbidden' })
    expect(readClaim({ kind: 'error', status: 503 }, false)).toEqual({ kind: 'unreadable', status: 503 })
  })
  it('Ready=False carries the condition message verbatim', () => {
    expect(readClaim(ok(cond('Ready', 'False', { message: 'RepositoryConfiguration krateo-system/github-blueprints-config does not exist', reason: 'Unavailable' })), true))
      .toEqual({ kind: 'blocked', message: 'RepositoryConfiguration krateo-system/github-blueprints-config does not exist' })
  })
  it('Ready=False/Creating is converging, not blocked; Unknown is still preparing; no conditions is preparing', () => {
    expect(readClaim(ok(cond('Ready', 'False', { reason: 'Creating' })), true).kind).toBe('preparing')
    expect(readClaim(ok(cond('Ready', 'Unknown', { reason: 'ZeroEvidence' })), true).kind).toBe('preparing')
    expect(readClaim(ok({}), true).kind).toBe('preparing')
  })
  it('Ready or Synced True moves on', () => {
    expect(readClaim(ok(cond('Ready', 'True', { reason: 'Available' })), true).kind).toBe('ready')
    expect(readClaim(ok(written(cond('Synced', 'True'))), true).kind).toBe('ready')
  })
})

describe('readRepository', () => {
  it('default_branch is the chart gate: its presence is ready', () => {
    expect(readRepository(ok({ status: { default_branch: 'main' } })).kind).toBe('ready')
  })
  it('a Repository without default_branch is creating; with a False condition it carries the git host error', () => {
    expect(readRepository(ok({})).kind).toBe('creating')
    expect(readRepository(ok(cond('Synced', 'False', { message: 'POST /orgs/x/repos: 422 name already exists' }))))
      .toEqual({ kind: 'failed', message: 'POST /orgs/x/repos: 422 name already exists' })
  })
  it('404, 403 and a 5xx are told apart', () => {
    expect(readRepository({ kind: 'not-found' }).kind).toBe('absent')
    expect(readRepository({ kind: 'forbidden' }).kind).toBe('forbidden')
    expect(readRepository({ kind: 'error', status: 500 }).kind).toBe('unreadable')
  })
})

describe('readLocalResource', () => {
  it('Ready=True is committed; Synced=False is refused for now, with the git error, and not terminal', () => {
    expect(readLocalResource(ok(written(cond('Synced', 'True', { message: 'done' }))))).toMatchObject({ message: 'done', ok: true, state: 'committed' })
    expect(readLocalResource(ok(cond('Synced', 'False', { message: 'failed to clone: authentication required' })))).toMatchObject({ message: 'failed to clone: authentication required', ok: null, state: 'refused' })
  })
  it('404 / 403 / 5xx / no Synced yet are four different non-terminal states', () => {
    expect(readLocalResource({ kind: 'not-found' })).toMatchObject({ message: 'waiting — not rendered yet', ok: null, state: 'missing' })
    expect(readLocalResource({ kind: 'forbidden' })).toMatchObject({ ok: null, state: 'forbidden' })
    expect(readLocalResource({ kind: 'error', status: 502 })).toMatchObject({ message: 'status could not be read (HTTP 502)', ok: null, state: 'error' })
    expect(readLocalResource(ok({ status: {} }))).toMatchObject({ message: 'pending — not reconciled yet', ok: null, state: 'unreconciled' })
  })
  it('readLocalResourceCondition keeps the bare-object contract', () => {
    expect(readLocalResourceCondition(null).ok).toBeNull()
    expect(readLocalResourceCondition(written(cond('Synced', 'True'))).ok).toBe(true)
  })
})

describe('allResolved', () => {
  const mk = (value: boolean | null): LocalResourceStatus => ({ message: '', name: 'n', ok: value, path: 'p' })
  it('is true only once every status has committed or failed', () => {
    expect(allResolved([mk(true), mk(false)])).toBe(true)
    expect(allResolved([mk(true), mk(null)])).toBe(false)
    expect(allResolved([])).toBe(false)
  })
})

describe('describePublish — each state names its own cause', () => {
  const files = (...states: ReturnType<typeof readLocalResource>[]): LocalResourceStatus[] =>
    states.map((state, index) => ({ ...state, name: `publish-claude-api-00${index}`, path: `f${index}.yaml` }))
  const missing = readLocalResource({ kind: 'not-found' })
  const committed = readLocalResource(ok(written(cond('Synced', 'True'))))
  const failed = readLocalResource(ok(cond('Synced', 'False', { message: 'push rejected', reason: 'Blocked' })), ['Blocked'])
  const base = (over: Partial<PublishProgress>): PublishProgress => ({ claim: { kind: 'ready' }, files: files(missing, missing), repository: null, ...over })

  it('registering', () => {
    const text = describePublish(base({ claim: { kind: 'registering' } }), target)
    expect(text).toContain('Registering the publish to `krateo-blueprints/claude-api`')
    expect(text).not.toMatch(/not created yet|publish again|LocalResource/)
  })
  it('can\'t see the status (403) — does not claim pending', () => {
    const text = describePublish(base({ claim: { kind: 'forbidden' } }), target)
    expect(text).toContain('do not have permission to see this publish')
    expect(text).not.toContain('pending')
  })
  it('render failure — the condition message verbatim under a plain sentence', () => {
    const text = describePublish(base({ claim: { kind: 'blocked', message: 'RepositoryConfiguration does not exist' } }), target)
    expect(text).toContain('is blocked')
    expect(text).toContain('> RepositoryConfiguration does not exist')
  })
  it('repository gate: creating, then its error', () => {
    expect(describePublish(base({ repository: { kind: 'creating' } }), target)).toContain('Creating the repository `krateo-blueprints/claude-api`')
    const err = describePublish(base({ repository: { kind: 'failed', message: '403 Resource not accessible' } }), target)
    expect(err).toContain('is not ready')
    expect(err).toContain('> 403 Resource not accessible')
  })
  it('files in progress: the counted list with each file\'s own reason', () => {
    const text = describePublish(base({ files: files(committed, readLocalResource({ kind: 'forbidden' })) }), target)
    expect(text).toContain('1/2 committed')
    expect(text).toContain('✓ `f0.yaml`')
    expect(text).toContain('don\'t have'.replace('don\'t', 'do not'))
  })
  it('mixed terminal files: list with the failed file\'s message, no "done" line', () => {
    const text = describePublish(base({ files: files(committed, failed) }), target)
    expect(text).toContain('1/2 committed')
    expect(text).toContain('✗ `f1.yaml` — push rejected')
    expect(text).not.toContain('Every file is committed')
  })
  it('every file left refused: our own sentence with the first one’s details, no failure', () => {
    const refused = readLocalResource(ok(cond('Synced', 'False', { message: 'push rejected' })))
    const text = describePublish(base({ files: files(committed, refused) }), target)
    expect(text).toContain('The platform keeps trying.')
    expect(text).toContain('Details: f1.yaml: push rejected.')
    expect(text).not.toContain('✗')
  })
  it('all committed', () => {
    const text = describePublish(base({ files: files(committed, committed) }), target)
    expect(text).toContain('2/2 committed')
    expect(text).toContain('Every file is committed to branch `builder/claude-api`')
  })
  it('never tells the person to publish again or to look at cluster objects, in any state', () => {
    const all = [
      base({ claim: { kind: 'registering' } }), base({ claim: { kind: 'gone' } }), base({ claim: { kind: 'unreadable', status: 500 } }),
      base({ claim: { kind: 'preparing' } }), base({ repository: { kind: 'forbidden' } }), base({}),
    ]
    all.forEach((progress) => expect(describePublish(progress, target)).not.toMatch(/publish again|Stopped watching|in the cluster/))
  })
})

describe('summarizePublishStatus', () => {
  it('renders the destination header, per-file lines, and counts', () => {
    const md = summarizePublishStatus([
      { message: 'committed', name: 'p-000', ok: true, path: 'Chart.yaml' },
      { message: 'waiting', name: 'p-001', ok: null, path: 'values.yaml' },
    ], target)
    expect(md).toContain('`krateo-blueprints/claude-api`')
    expect(md).toContain('1/2 committed')
    expect(md).toContain('… `values.yaml`')
  })
})

describe('pendingStatuses', () => {
  it('seeds one waiting status per held file, index-named, in the held order', () => {
    expect(pendingStatuses('publish-x', ['Chart.yaml', 'values.yaml']).map((status) => [status.name, status.path, status.ok]))
      .toEqual([['publish-x-000', 'Chart.yaml', null], ['publish-x-001', 'values.yaml', null]])
  })
})

/** A cluster the test drives: each object is a ReadResult the poll will see. */
const makeCluster = () => {
  const state: { claim: ReadResult; repository: ReadResult; files: ReadResult[]; calls: string[] } = {
    calls: [], claim: { kind: 'not-found' }, files: [{ kind: 'not-found' }, { kind: 'not-found' }], repository: { kind: 'not-found' },
  }
  const respond = (result: ReadResult) => {
    if (result.kind === 'ok') { return Promise.resolve({ json: () => Promise.resolve(result.object), ok: true, status: 200 }) }
    const statuses = { error: result.kind === 'error' ? result.status ?? 500 : 500, forbidden: 403, 'not-found': 404 }
    const status = statuses[result.kind]
    return Promise.resolve({ json: () => Promise.resolve(null), ok: false, status })
  }
  const fetchMock = vi.fn((input: string) => {
    const url = new URL(input)
    const resource = url.searchParams.get('resource') ?? ''
    const name = url.searchParams.get('name') ?? ''
    state.calls.push(`${resource}/${name}`)
    if (resource === 'builderpublishes') { return respond(state.claim) }
    if (resource === 'repositories') { return respond(state.repository) }
    return respond(state.files[Number(name.slice(-3))] ?? { kind: 'not-found' })
  })
  return { fetchMock, state }
}

describe('trackPublishStatus', () => {
  const cfg = { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow/' }, params: {} } as Config
  const claimCoords = { apiVersion: 'composition.krateo.io/v1-9-1', namespace: 'krateo-system', paths: ['Chart.yaml', 'values.yaml'], publishName: 'publish-claude-api', resource: 'builderpublishes', target }
  let store: AgentikoMessage[] = []
  const setMessages = (updater: (prev: AgentikoMessage[]) => AgentikoMessage[]) => { store = updater(store) }
  const text = () => store[0]?.text ?? ''
  const stops: (() => void)[] = []
  const track = (options = {}) => {
    const stop = trackPublishStatus(cfg, claimCoords, setMessages, () => 'status-1', { delayMs: 10, maxDelayMs: 100, ...options })
    stops.push(stop)
    return stop
  }

  beforeEach(() => {
    vi.useFakeTimers()
    store = []
    sessionStorage.clear()
  })
  afterEach(() => {
    stops.splice(0).forEach((stop) => stop())
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('claim 404 → registering, then claim ready + repository creating, then files commit', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    const onCommitted = vi.fn()
    track({ onCommitted })
    expect(text()).toContain('Registering')
    await vi.advanceTimersByTimeAsync(1)
    expect(text()).toContain('Registering the publish')
    // The message says WHICH publish it is, so the rail can list its stages under it.
    expect(store[0].publishClaim).toEqual({ namespace: 'krateo-system', publishName: 'publish-claude-api' })

    state.claim = ok(cond('Ready', 'True', { reason: 'Available' }))
    state.repository = ok({})
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('Creating the repository `krateo-blueprints/claude-api`')
    expect(store[0].streaming).toBe(true)

    state.repository = ok({ status: { default_branch: 'main' } })
    state.files = [ok(written(cond('Synced', 'True'))), ok({ status: {} })]
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('1/2 committed')
    expect(onCommitted).not.toHaveBeenCalled()

    state.files = [ok(written(cond('Synced', 'True'))), ok(written(cond('Synced', 'True')))]
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('Every file is committed')
    expect(store[0].streaming).toBe(false)
    expect(onCommitted).toHaveBeenCalledTimes(1)
    expect(loadTracking()).toEqual([])
  })

  it('reads the claim at the resolved GVR, the Repository by its chart name, the files by index', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    track()
    await vi.advanceTimersByTimeAsync(1)
    expect(state.calls).toEqual(expect.arrayContaining(['builderpublishes/publish-claude-api', 'repositories/publish-claude-api-repo', 'localresources/publish-claude-api-000', 'localresources/publish-claude-api-001']))
    const claimUrl = new URL(fetchMock.mock.calls.find(([url]) => new URL(url).searchParams.get('resource') === 'builderpublishes')![0])
    expect(claimUrl.searchParams.get('apiVersion')).toBe('composition.krateo.io/v1-9-1')
  })

  it('Ready=False shows the condition message and keeps watching; recovery proceeds', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'False', { message: 'RepositoryConfiguration krateo-system/github-blueprints-config does not exist', reason: 'Unavailable' }))
    track()
    await vi.advanceTimersByTimeAsync(1)
    expect(text()).toContain('> RepositoryConfiguration krateo-system/github-blueprints-config does not exist')
    expect(store[0].streaming).toBe(false)
    state.claim = ok(cond('Ready', 'True'))
    state.files = [ok(written(cond('Synced', 'True'))), ok(written(cond('Synced', 'True')))]
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('Every file is committed')
  })

  it('403 on the claim does not claim pending; a 403 on a file is said on that file', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = { kind: 'forbidden' }
    state.repository = { kind: 'forbidden' }
    state.files = [{ kind: 'forbidden' }, { kind: 'forbidden' }]
    track()
    await vi.advanceTimersByTimeAsync(1)
    expect(text()).toContain('do not have permission to see this publish')
    expect(text()).not.toMatch(/pending|not created/)
  })

  it('a refused file does not end the watch: it says it is waiting, and completes when the provider’s retry succeeds', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'True'))
    state.files = [ok(written(cond('Synced', 'True'))), ok(cond('Synced', 'False', { message: 'push rejected: protected branch' }))]
    const onCommitted = vi.fn()
    track({ onCommitted })
    await vi.advanceTimersByTimeAsync(1)
    expect(text()).toContain('Details: values.yaml: push rejected: protected branch.')
    expect(store[0].streaming).toBe(true)
    expect(onCommitted).not.toHaveBeenCalled()

    state.files = [ok(written(cond('Synced', 'True'))), ok(written(cond('Synced', 'True')))]
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('Every file is committed')
    expect(onCommitted).toHaveBeenCalledTimes(1)
  })

  it('a claim that was seen and then disappears is "removed", and the watch ends', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'True'))
    track()
    await vi.advanceTimersByTimeAsync(1)
    state.claim = { kind: 'not-found' }
    await vi.advanceTimersByTimeAsync(200)
    expect(text()).toContain('was removed')
    expect(loadTracking()).toEqual([])
  })

  it('NO GIVE-UP: still polling after a day with nothing changing, and it completes when the platform does', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'True'))
    state.repository = ok({})
    track({ maxDelayMs: 30_000 })
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
    const calls = fetchMock.mock.calls.length
    expect(text()).toContain('Creating the repository')
    expect(text()).not.toMatch(/Stopped watching|publish again/)
    expect(store[0].streaming).toBe(true)
    // back-off is cadence: about 4 reads per 30 s round: far fewer than a fixed 10 ms poll, and never zero
    expect(calls).toBeGreaterThan(100)
    expect(calls).toBeLessThan(20_000)
    state.repository = ok({ status: { default_branch: 'main' } })
    state.files = [ok(written(cond('Synced', 'True'))), ok(written(cond('Synced', 'True')))]
    await vi.advanceTimersByTimeAsync(31_000)
    expect(text()).toContain('Every file is committed')
  })

  it('persists the tracked publish and resumes it after a reload, updating the same message', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'True'))
    state.repository = ok({})
    track()
    await vi.advanceTimersByTimeAsync(1)
    expect(loadTracking()).toEqual([expect.objectContaining({ apiVersion: 'composition.krateo.io/v1-9-1', claimSeen: true, namespace: 'krateo-system', paths: claimCoords.paths, publishName: 'publish-claude-api', statusId: 'status-1', target })])

    // "reload": the closure is gone, the message list is restored with the earlier message, storage survives
    stops.splice(0).forEach((stop) => stop())
    const restored = store
    store = restored
    // the claim was seen before the reload, so a 404 now is "removed", not "registering"
    state.claim = { kind: 'not-found' }
    resumePublishTracking(cfg, setMessages, () => 'other-id', { delayMs: 10 })
    await vi.advanceTimersByTimeAsync(1)
    expect(store).toHaveLength(1)
    expect(store[0].id).toBe('status-1')
    expect(text()).toContain('was removed')
  })

  it('a resume of a still-running publish keeps going to completion and is idempotent', async () => {
    const { fetchMock, state } = makeCluster()
    vi.stubGlobal('fetch', fetchMock)
    state.claim = ok(cond('Ready', 'True'))
    track()
    stops.splice(0).forEach((stop) => stop())
    resumePublishTracking(cfg, setMessages, () => 'x', { delayMs: 10 })
    resumePublishTracking(cfg, setMessages, () => 'x', { delayMs: 10 })
    state.files = [ok(written(cond('Synced', 'True'))), ok(written(cond('Synced', 'True')))]
    await vi.advanceTimersByTimeAsync(50)
    expect(store).toHaveLength(1)
    expect(text()).toContain('Every file is committed')
    expect(loadTracking()).toEqual([])
  })
})

describe('fetchLocalResourceStatuses', () => {
  const cfg = { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow/' }, params: {} } as Config
  afterEach(() => { vi.unstubAllGlobals() })

  it('GETs each LocalResource by its deterministic name over snowplow /call', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ json: () => Promise.resolve(written(cond('Synced', 'True'))), ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    const statuses = await fetchLocalResourceStatuses(cfg, 'krateo-system', 'publish-sock-shop', ['Chart.yaml', 'values.yaml'])
    expect(statuses.map((status) => status.ok)).toEqual([true, true])
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe('/call')
    expect(url.searchParams.get('resource')).toBe('localresources')
    expect(url.searchParams.get('apiVersion')).toBe('git.krateo.io/v1alpha1')
    expect(url.searchParams.get('name')).toBe('publish-sock-shop-000')
  })

  it('returns unavailable statuses (no throw) when no snowplow endpoint is configured', async () => {
    const statuses = await fetchLocalResourceStatuses({ api: {}, params: {} } as Config, 'krateo-system', 'publish-x', ['a', 'b'])
    expect(statuses).toHaveLength(2)
    expect(statuses.every((status) => status.ok === null)).toBe(true)
  })
})

describe('publishStages: four stages from the objects', () => {
  const file = (state: 'committed' | 'failed' | 'missing' | 'unreconciled', path = 'Chart.yaml', message = ''): LocalResourceStatus => ({
    message, name: path, ok: { committed: true, failed: false, missing: null, unreconciled: null }[state], path, state,
  })
  const base: StageReads = { changeRequest: 'absent', claim: { kind: 'ready' }, files: [], hasLink: false, repository: { kind: 'ready' } }
  const statuses = (reads: Partial<StageReads>) => publishStages({ ...base, ...reads }).map((stage) => stage.status)

  it('a claim just posted: the first stage is in progress and the three after it wait', () => {
    expect(statuses({ claim: { kind: 'registering' }, repository: { kind: 'absent' } })).toEqual(['process', 'wait', 'wait', 'wait'])
  })

  it('a claim the platform could not prepare names the platform’s own reason, and nothing after it moves', () => {
    const stages = publishStages({ ...base, claim: { kind: 'blocked', message: 'name too long' }, repository: { kind: 'absent' } })
    expect(stages.map((stage) => stage.status)).toEqual(['error', 'wait', 'wait', 'wait'])
    expect(stages[0]?.description).toBe('name too long')
  })

  it('the repository being created, and the git host’s own error when it fails', () => {
    expect(statuses({ repository: { kind: 'creating' } })).toEqual(['finish', 'process', 'wait', 'wait'])
    const stages = publishStages({ ...base, repository: { kind: 'failed', message: 'name already exists' } })
    expect(stages.map((stage) => stage.status)).toEqual(['finish', 'error', 'wait', 'wait'])
    expect(stages[1]?.description).toContain('name already exists')
  })

  it('files: progress, then one failed file with its path and message, then all committed', () => {
    expect(statuses({ files: [file('committed', 'a.yaml'), file('unreconciled', 'b.yaml')] })).toEqual(['finish', 'finish', 'process', 'wait'])
    const failed = publishStages({ ...base, files: [file('committed', 'a.yaml'), file('failed', 'dir/b.yaml', 'branch is protected')] })
    expect(failed.map((stage) => stage.status)).toEqual(['finish', 'finish', 'error', 'wait'])
    expect(failed[2]?.description).toContain('dir/b.yaml')
    expect(failed[2]?.description).toContain('branch is protected')
    expect(statuses({ changeRequest: 'absent', files: [file('committed', 'a.yaml'), file('committed', 'b.yaml')] })).toEqual(['finish', 'finish', 'finish', 'process'])
  })

  it('files: waiting only when every file left is refused, and it does not settle', () => {
    const refused = { details: 'push rejected.', message: 'push rejected', name: 'b', ok: null, path: 'b.yaml', state: 'refused' as const }
    const waiting = publishStages({ ...base, files: [file('committed', 'a.yaml'), refused] })
    expect(waiting.map((stage) => stage.status)).toEqual(['finish', 'finish', 'process', 'wait'])
    expect(waiting[2]?.description).toContain('Details: b.yaml: push rejected.')
    expect(stagesSettled(waiting)).toBe(false)
    const mixed = publishStages({ ...base, files: [refused, file('unreconciled', 'c.yaml')] })
    expect(mixed[2]?.description).not.toContain('The platform keeps trying.')
  })

  it('files exist before the repository can be read by this person: the stages before them are finished (evidence of a later stage)', () => {
    expect(statuses({ claim: { kind: 'forbidden' }, files: [file('committed')], repository: { kind: 'forbidden' } })).toEqual(['finish', 'finish', 'finish', 'process'])
    // CONTROL: without any file the same reads leave the claim and the repository in progress
    expect(statuses({ claim: { kind: 'forbidden' }, files: [], repository: { kind: 'forbidden' } })).toEqual(['process', 'wait', 'wait', 'wait'])
  })

  it('change request: open and merged are finished, closed is an error, no object with a link is opened, no object without one is being opened', () => {
    const files = [file('committed')]
    expect(statuses({ changeRequest: 'open', files })[3]).toBe('finish')
    expect(statuses({ changeRequest: 'merged', files })[3]).toBe('finish')
    expect(statuses({ changeRequest: 'closed', files })[3]).toBe('error')
    expect(statuses({ changeRequest: 'absent', files, hasLink: true })[3]).toBe('finish')
    expect(statuses({ changeRequest: 'absent', files, hasLink: false })[3]).toBe('process')
    expect(statuses({ changeRequest: 'forbidden', files })[3]).toBe('process')
  })

  it('no change-request state counts before every file is committed', () => {
    expect(statuses({ changeRequest: 'merged', files: [file('committed'), file('unreconciled')] })[3]).toBe('wait')
  })

  it('settles on a merge or a failure, never on time', () => {
    const files = [file('committed')]
    expect(stagesSettled(publishStages({ ...base, changeRequest: 'merged', files }))).toBe(true)
    expect(stagesSettled(publishStages({ ...base, changeRequest: 'open', files }))).toBe(false)
    expect(stagesSettled(publishStages({ ...base, files: [file('failed', 'x', 'no')] }))).toBe(true)
  })
})

describe('publish objects read into stages', () => {
  it('readChangeRequest tells merged, closed, open, absent, forbidden and unreadable apart', () => {
    expect(readChangeRequest(ok({ status: { merged: true } }))).toBe('merged')
    expect(readChangeRequest(ok({ status: { merged_at: '2026-12-22T10:00:00Z' } }))).toBe('merged')
    expect(readChangeRequest(ok({ status: { state: 'closed' } }))).toBe('closed')
    expect(readChangeRequest(ok({ status: { state: 'open' } }))).toBe('open')
    expect(readChangeRequest({ kind: 'not-found' })).toBe('absent')
    expect(readChangeRequest({ kind: 'forbidden' })).toBe('forbidden')
    expect(readChangeRequest({ kind: 'error', status: 500 })).toBe('unreadable')
  })

  it('heldPathOf joins the directory and the file name from the LocalResource itself', () => {
    expect(heldPathOf({ spec: { fromResource: { fileName: 'values.yaml' }, toRepo: { path: '/templates' } } })).toBe('templates/values.yaml')
    expect(heldPathOf({ spec: { fromResource: { fileName: 'Chart.yaml' }, toRepo: { path: '/' } } })).toBe('Chart.yaml')
    expect(heldPathOf({})).toBe('')
  })
})

describe('publishVerdict: the headline follows from the stages', () => {
  const file = (ok: boolean | null): LocalResourceStatus => ({ message: ok === false ? 'refused' : '', name: 'f', ok, path: 'Chart.yaml', state: ({ false: 'failed', null: 'unreconciled', true: 'committed' } as const)[String(ok) as 'true' | 'false' | 'null'] })
  const base: StageReads = { changeRequest: 'absent', claim: { kind: 'ready' }, files: [], hasLink: false, repository: { kind: 'ready' } }
  const verdict = (reads: Partial<StageReads>) => {
    const full = { ...base, ...reads }
    return publishVerdict(full, publishStages(full))
  }
  it('waiting or running is information and names the stage that is on', () => {
    expect(verdict({ claim: { kind: 'registering' }, repository: { kind: 'absent' } })).toEqual({ kind: 'running', stage: 'Publish recorded' })
    expect(verdict({ repository: { kind: 'creating' } })).toEqual({ kind: 'running', stage: 'Repository' })
    expect(verdict({ files: [file(true), file(null)] })).toEqual({ kind: 'running', stage: 'Files' })
  })
  it('a failed stage stops, and names it', () => {
    expect(verdict({ repository: { kind: 'failed', message: 'x' } })).toEqual({ kind: 'stopped', stage: 'Repository' })
    expect(verdict({ files: [file(false)] })).toEqual({ kind: 'stopped', stage: 'Files' })
    expect(verdict({ changeRequest: 'closed', files: [file(true)] })).toEqual({ kind: 'stopped', stage: 'Change request' })
  })
  it('only an open change request is Published, and a merged one is merged', () => {
    expect(verdict({ changeRequest: 'open', files: [file(true)] })).toEqual({ kind: 'open' })
    expect(verdict({ changeRequest: 'merged', files: [file(true)] })).toEqual({ kind: 'merged' })
  })
  it('CONTROL: files committed but no change request yet is not Published', () => {
    expect(verdict({ changeRequest: 'absent', files: [file(true)] }).kind).toBe('running')
    expect(verdict({ changeRequest: 'forbidden', files: [file(true)] }).kind).toBe('running')
  })
  it('a host with no change request object is Published only with the provider link', () => {
    expect(verdict({ changeRequest: 'absent', files: [file(true)], hasLink: true })).toEqual({ kind: 'open' })
    expect(verdict({ changeRequest: 'absent', files: [file(true)], hasLink: false }).kind).toBe('running')
  })
  it('nothing readable is neutral, never Published', () => {
    expect(verdict({ changeRequest: 'unreadable', claim: { kind: 'unreadable', status: null }, repository: { kind: 'unreadable' } })).toEqual({ kind: 'unread' })
    expect(verdict({ changeRequest: 'forbidden', claim: { kind: 'forbidden' }, repository: { kind: 'forbidden' } })).toEqual({ kind: 'unread' })
  })
})
