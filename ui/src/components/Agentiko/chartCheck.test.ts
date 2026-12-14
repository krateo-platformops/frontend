import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBlueprintDraftStore } from './blueprintDraftStore'
import { agentBuild, CHECKED_VERBS, checkSessions, findCheckedDraft, isCheckedPage, MAX_CHECK_SESSIONS, resolveCheck, resolveCheckedPreviews } from './chartCheck'
import { draftCheckId } from './checkId'
import { getComposeRefusals } from './composeRequest'
import { treeHash } from './draftRecord'
import { pageDraftFiles } from './pageDraft'
import type { AgentikoMessage, EvidenceEntry } from './types'

const FILES: Record<string, string> = {
  'Chart.yaml': 'apiVersion: v2\nname: cnpg-postgres\nversion: 0.1.0\n',
  'templates/cluster.yaml': 'apiVersion: postgresql.cnpg.io/v1\nkind: Cluster\n',
  'values.yaml': 'instances: 1\n',
}
const CHECK = treeHash(FILES)

const call = (id: string, files: Record<string, string>) => ({
  functionCall: { args: { files: Object.entries(files).map(([path, content]) => ({ content, path })), mode: 'author' }, id, name: 'validate_chart' },
})

/** As kagent stores it: adk-go's `{output: <MCP structured content>}`, FastMCP's `{result: <str>}`. */
const response = (id: string, verdict: Record<string, unknown>) => ({
  functionResponse: { id, name: 'validate_chart', response: { output: { result: JSON.stringify(verdict) } } },
})

/** A session-store event row: `data` is the ADK event as JSON text. */
const event = (...parts: unknown[]) => ({ created_at: '2026-12-14T10:27:09Z', data: JSON.stringify({ content: { parts, role: 'model' } }), id: 'e1' })

const CHART = CHECKED_VERBS.previewBlueprint
const PAGE = CHECKED_VERBS.previewPage
const findCheckedChart = (events: readonly unknown[], check: string) => findCheckedDraft(events, check, CHART)?.rawTemplates

const WIDGETS: Record<string, unknown>[] = [
  { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Flex', metadata: { name: 'page-agents', namespace: 'krateo-system' }, spec: { widgetData: { items: [] } } },
  { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Table', metadata: { name: 'agents-table', namespace: 'krateo-system' }, spec: { widgetData: { columns: [] } } },
]
const PAGE_CHECK = draftCheckId(WIDGETS)

/** A validate_draft call, and its verdict as adk-go stores an MCP text result: `{output: "<text>"}`. */
const pageCall = (id: string, files: unknown[]) => ({ functionCall: { args: { builder: 'portal-builder', files }, id, name: 'validate_draft' } })
const pageResponse = (id: string, verdict: Record<string, unknown>) => ({
  functionResponse: { id, name: 'validate_draft', response: { output: JSON.stringify(verdict) } },
})

describe('findCheckedDraft (chart)', () => {
  it('returns the files of the passing check the id names', () => {
    const events = [event(call('c1', FILES), response('c1', { checkId: CHECK, ok: true, steps: [] }))]
    expect(findCheckedChart(events, CHECK)).toEqual(FILES)
  })

  it('skips a failing check and finds the passing one after it', () => {
    const broken = { ...FILES, 'values.yaml': 'instances: [\n' }
    const events = [event(
      call('c1', broken), response('c1', { checkId: treeHash(broken), failedStep: 'lint', ok: false }),
      call('c2', FILES), response('c2', { checkId: CHECK, ok: true }),
    )]
    expect(findCheckedChart(events, CHECK)).toEqual(FILES)
    expect(findCheckedChart(events, treeHash(broken))).toBeUndefined()
  })

  it('refuses files that do not hash to the id, whatever the verdict says', () => {
    const tampered = { ...FILES, 'values.yaml': 'instances: 3\n' }
    const events = [event(call('c1', tampered), response('c1', { checkId: CHECK, ok: true }))]
    expect(findCheckedChart(events, CHECK)).toBeUndefined()
  })

  it('reads a verdict sent as a bare string or as MCP text content', () => {
    const bare = { functionResponse: { id: 'c1', name: 'validate_chart', response: { output: JSON.stringify({ checkId: CHECK, ok: true }) } } }
    expect(findCheckedChart([event(call('c1', FILES)), event(bare)], CHECK)).toEqual(FILES)
    const content = { functionResponse: { id: 'c1', name: 'validate_chart', response: { content: [{ text: JSON.stringify({ checkId: CHECK, ok: true }), type: 'text' }] } } }
    expect(findCheckedChart([event(call('c1', FILES)), event(content)], CHECK)).toEqual(FILES)
  })

  it('reads an event stored as an object, or with an older runtime\'s `Content`', () => {
    const parts = [call('c1', FILES), response('c1', { checkId: CHECK, ok: true })]
    expect(findCheckedChart([{ data: { content: { parts } }, id: 'e1' }], CHECK)).toEqual(FILES)
    expect(findCheckedChart([{ data: JSON.stringify({ Content: { parts } }), id: 'e1' }], CHECK)).toEqual(FILES)
  })

  it('ignores other tools and anything that is not an event', () => {
    const other = { functionCall: { ...call('c1', FILES).functionCall, name: 'render_chart' } }
    expect(findCheckedChart([null, 'x', { data: '{' }, event(other, response('c1', { checkId: CHECK, ok: true }))], CHECK)).toBeUndefined()
  })
})

describe('findCheckedDraft (page)', () => {
  it('returns the objects of the passing validate_draft the id names, whatever order its keys came back in', () => {
    const stored = WIDGETS.map((object) => Object.fromEntries(Object.entries(object).reverse()))
    const events = [event(pageCall('p1', stored)), event(pageResponse('p1', { checkId: PAGE_CHECK, ok: true }))]
    expect(findCheckedDraft(events, PAGE_CHECK, PAGE)).toEqual({ widgets: stored })
  })

  it('keeps an empty list as sent: the stored call still hashes to the id', () => {
    const events = [event(pageCall('p1', WIDGETS)), event(pageResponse('p1', { checkId: PAGE_CHECK, ok: true }))]
    const widgets = findCheckedDraft(events, PAGE_CHECK, PAGE)?.widgets as Record<string, unknown>[]
    expect(widgets[0]).toMatchObject({ spec: { widgetData: { items: [] } } })
    const nulled = [WIDGETS[0], { ...WIDGETS[1], spec: { widgetData: { columns: null } } }]
    expect(findCheckedDraft([event(pageCall('p1', nulled), pageResponse('p1', { checkId: PAGE_CHECK, ok: true }))], PAGE_CHECK, PAGE)).toBeUndefined()
  })

  it('refuses objects that do not hash to the id, a failing verdict, and a chart check', () => {
    const tampered = [WIDGETS[0], { ...WIDGETS[1], metadata: { name: 'other-table' } }]
    expect(findCheckedDraft([event(pageCall('p1', tampered), pageResponse('p1', { checkId: PAGE_CHECK, ok: true }))], PAGE_CHECK, PAGE)).toBeUndefined()
    expect(findCheckedDraft([event(pageCall('p1', WIDGETS), pageResponse('p1', { checkId: PAGE_CHECK, ok: false }))], PAGE_CHECK, PAGE)).toBeUndefined()
    expect(findCheckedDraft([event(call('c1', FILES), response('c1', { checkId: CHECK, ok: true }))], CHECK, PAGE)).toBeUndefined()
  })
})

const delegation = (sessionId: string, agent = 'core_provider_agent'): EvidenceEntry => ({ agent, done: true, id: sessionId, kind: 'delegation', sessionId, tool: agent })
const message = (evidence: EvidenceEntry[]): AgentikoMessage => ({ evidence, id: evidence[0]?.id ?? 'm', role: 'assistant', text: '' } as AgentikoMessage)

describe('checkSessions', () => {
  it('lists this turn first, then earlier turns, newest first, once each', () => {
    const turn = [delegation('s3'), delegation('s4')]
    const earlier = [message([delegation('s1')]), message([delegation('s2'), delegation('s3')])]
    expect(checkSessions(turn, earlier)).toEqual(['s4', 's3', 's2', 's1'])
  })

  it('skips calls that are not hand-offs, and is bounded', () => {
    const read: EvidenceEntry = { done: true, id: 'r', kind: 'cluster', tool: 'k8s_get' }
    expect(checkSessions([read], [])).toEqual([])
    const many = Array.from({ length: 20 }, (_, index) => delegation(`s${index}`))
    expect(checkSessions(many, [])).toHaveLength(MAX_CHECK_SESSIONS)
  })
})

describe('resolveCheck', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const serve = (bySession: Record<string, unknown[] | number>) => {
    const fetchMock = vi.fn((url: string) => {
      const id = decodeURIComponent(url.split('/').at(-1)?.split('?')[0] ?? '')
      const events = bySession[id]
      if (typeof events === 'number' || events === undefined) {
        return Promise.resolve(new Response('nope', { status: typeof events === 'number' ? events : 404 }))
      }
      return Promise.resolve(new Response(JSON.stringify({ data: { events, session: { id } } }), { headers: { 'content-type': 'application/json' }, status: 200 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('reads each session as the person until one holds the check', async () => {
    const fetchMock = serve({ s1: [event(call('c1', FILES)), event(response('c1', { checkId: CHECK, ok: true }))], s2: [] })
    const result = await resolveCheck(CHECK, CHART, ['s2', 's1'], '/api/sessions', { Authorization: 'Bearer t' })
    expect(result).toEqual({ draft: { rawTemplates: FILES }, ok: true })
    expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s2?order=asc', { headers: { Authorization: 'Bearer t' } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('says why when no session holds it, counting the ones it could not read', async () => {
    serve({ s1: 403, s2: [] })
    const result = await resolveCheck(CHECK, CHART, ['s1', 's2'], '/api/sessions', {})
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.reason).toContain('1 of 2 sessions could not be read')
  })

  it('refuses a malformed id or an empty chat without reading anything', async () => {
    const fetchMock = serve({})
    expect((await resolveCheck('nope', CHART, ['s1'], '/api/sessions', {})).ok).toBe(false)
    expect((await resolveCheck(CHECK, CHART, [], '/api/sessions', {})).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('resolveCheckedPreviews', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const endpoint = 'http://gw/api/a2a/krateo-system/agentiko'

  it('turns a check into the files it judged, reading the session store beside the A2A endpoint', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: { events: [event(call('c1', FILES), response('c1', { checkId: CHECK, ok: true }))] } }), { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    const chips: never[] = []
    const navigate = { path: '/x', verb: 'navigate' }
    const run = await resolveCheckedPreviews([navigate, { check: CHECK, verb: 'previewBlueprint' }], { chips, earlier: [], endpoint, turn: [delegation('s1')] })
    expect(run).toEqual([navigate, { check: CHECK, rawTemplates: FILES, verb: 'previewBlueprint' }])
    expect(fetchMock.mock.calls[0]).toEqual(['http://gw/api/sessions/s1?order=asc', expect.anything()])
    expect(chips).toEqual([])
  })

  it('drops one that does not resolve: a chip for the person, the reason for the model', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: { events: [] } }), { status: 200 }))))
    const chips: { label: string }[] = []
    const run = await resolveCheckedPreviews([{ check: CHECK, verb: 'previewBlueprint' }], { chips: chips as never[], earlier: [], endpoint, turn: [delegation('s1')] })
    expect(run).toEqual([])
    expect(chips[0].label).toBe('preview blocked — the checked chart could not be found')
    expect(getComposeRefusals()?.at(-1)).toMatchObject({ tried: `previewBlueprint check ${CHECK}` })
  })

  it('turns a page check into the widgets it judged, and marks them as a checked page', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: { events: [event(pageCall('p1', WIDGETS), pageResponse('p1', { checkId: PAGE_CHECK, ok: true }))] } }), { status: 200 }))))
    const chips: { label: string }[] = []
    const run = await resolveCheckedPreviews([{ check: PAGE_CHECK, nav: { label: 'Agents' }, verb: 'previewPage' }], { chips: chips as never[], earlier: [], endpoint, turn: [delegation('s1', 'frontend_agent')] })
    expect(run).toEqual([{ check: PAGE_CHECK, nav: { label: 'Agents' }, verb: 'previewPage', widgets: WIDGETS }])
    expect(isCheckedPage(run[0].widgets as object)).toBe(true)
    expect(isCheckedPage([...WIDGETS])).toBe(false)
    expect(chips).toEqual([])
  })

  it('refuses a page check it cannot find, in the page\'s words', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: { events: [] } }), { status: 200 }))))
    const chips: { label: string }[] = []
    expect(await resolveCheckedPreviews([{ check: PAGE_CHECK, verb: 'previewPage' }], { chips: chips as never[], earlier: [], endpoint, turn: [delegation('s1')] })).toEqual([])
    expect(chips[0].label).toBe('preview blocked — the checked page could not be found')
    expect(getComposeRefusals()?.at(-1)?.reason).toContain('send the page as widgets')
  })
})

describe('agentBuild', () => {
  const store = createBlueprintDraftStore()

  it('starts a new build from the check, else from the tree', () => {
    expect(agentBuild({ check: CHECK, rawTemplates: FILES, verb: 'previewBlueprint' }, null, 'thread-a')).toBe(CHECK)
    const other = { ...FILES, 'values.yaml': 'instances: 2\n' }
    expect(agentBuild({ rawTemplates: other, verb: 'previewBlueprint' }, null, 'thread-a')).toBe(treeHash(other))
    expect(agentBuild({ verb: 'previewBlueprint' }, null, 'thread-a')).toBeUndefined()
  })

  it('keeps the held chart\'s build for a revision in the chat that built it, and only there', () => {
    const first = agentBuild({ check: CHECK, rawTemplates: FILES, verb: 'previewBlueprint' }, null, 'thread-b') as string
    const held = store.set(FILES, 'blueprint', first)
    const revised = { ...FILES, 'values.yaml': 'instances: 3\n' }
    const heldDraft = held.ok ? held.held : null
    expect(agentBuild({ rawTemplates: revised, verb: 'previewBlueprint' }, heldDraft, 'thread-b')).toBe(first)
    expect(agentBuild({ rawTemplates: revised, verb: 'previewBlueprint' }, heldDraft, 'thread-c')).toBe(treeHash(revised))
    const renamed = { ...FILES, 'Chart.yaml': 'apiVersion: v2\nname: other-chart\nversion: 0.1.0\n' }
    expect(agentBuild({ rawTemplates: renamed, verb: 'previewBlueprint' }, heldDraft, 'thread-b')).toBe(treeHash(renamed))
  })
})

describe('agentBuild (page)', () => {
  const store = createBlueprintDraftStore()

  it('starts a page build from the check, and keeps it for a revision of the same page in the same chat', () => {
    const first = agentBuild({ check: PAGE_CHECK, verb: 'previewPage', widgets: WIDGETS }, null, 'thread-p') as string
    expect(first).toBe(PAGE_CHECK)
    const pageFiles = pageDraftFiles(WIDGETS) as Record<string, string>
    const held = store.set(pageFiles, 'page', first)
    const heldDraft = held.ok ? held.held : null
    const revised = [WIDGETS[0], { ...WIDGETS[1], spec: { widgetData: { columns: [{ title: 'Name' }] } } }]
    expect(agentBuild({ verb: 'previewPage', widgets: revised }, heldDraft, 'thread-p')).toBe(first)
    expect(agentBuild({ verb: 'previewPage', widgets: revised }, heldDraft, 'thread-q')).toBe(treeHash(pageDraftFiles(revised) as Record<string, string>))
    expect(agentBuild({ verb: 'previewPage', widgets: [] }, heldDraft, 'thread-p')).toBeUndefined()
  })
})
