/**
 * An action whose submit is a SET of writes (`ops`, or `fanOutPath`) and that carries `successMessage` + `successMessageKey`:
 * the widget's keys are resolved first (the viewer's language), and the success toast then says that text, in Italian
 * for an Italian viewer. `successMessage` is a translatable field (i18n/translatableFields.generated.ts), so nothing here
 * needed a new field; this is the end-to-end proof for the two set shapes.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../i18n'
import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

const BUNDLE = 'translation'
const KEY = 'test.set.shared'

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((_expression: string, input: Record<string, unknown>) => Promise.resolve(String((input.json as { items?: string } | undefined)?.items ?? 'x'))),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const answered = (): Response => ({ ok: true, status: 201, text: () => Promise.resolve('{}') } as unknown as Response)
const ref = (id: string, resource: string) => ({ allowed: true, id, path: `/call?apiVersion=v1&resource=${resource}`, payload: {}, verb: 'POST' as const })
const refs = (): ResourcesRefs => ({ items: [ref('store', 'secrets'), ref('create', 'users')] })

/** The action as the page hands it to dispatch: out of a widget whose keys were resolved for the viewer. */
const resolved = (action: Record<string, unknown>): RestAction =>
  (resolveMessageKeys({ actions: { rest: [action] } }) as unknown as { actions: { rest: RestAction[] } }).actions.rest[0]

const words = { successMessage: 'Shared. It takes effect within a few seconds.', successMessageKey: KEY }
const successShown = (ctx: ActionContext): { description: string; message: string } => (ctx.notification.success as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string; message: string }

describe('a set action\'s success message, resolved by key, reaches the toast in the viewer\'s language', () => {
  beforeEach(async () => {
    i18n.addResources('en', BUNDLE, { [KEY]: 'Shared. It takes effect within a few seconds.' })
    i18n.addResources('it', BUNDLE, { [KEY]: 'Condiviso. Ha effetto entro pochi secondi.' })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(answered())))
    await setLocale('it')
  })
  afterEach(async () => {
    vi.unstubAllGlobals()
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  it('ops: the Italian text', async () => {
    const action = resolved({ headers: [], id: 'a1', ops: [{ payload: { kind: 'Secret' }, resourceRefId: 'store' }, { payload: { kind: 'User' }, resourceRefId: 'create' }], resourceRefId: 'store', type: 'rest', ...words })
    expect(action.successMessage).toBe('Condiviso. Ha effetto entro pochi secondi.')
    const ctx = makeCtx()
    await dispatchAction(action, { customPayload: { username: 'ana' }, resourcesRefs: refs() }, ctx)
    expect(successShown(ctx).description).toBe('Condiviso. Ha effetto entro pochi secondi.')
  })

  it('fanOutPath: the Italian text', async () => {
    const action = resolved({ fanOutPath: 'items', headers: [], id: 'a2', payload: { kind: 'Secret' }, payloadToOverride: [{ name: 'metadata.name', value: '${ .json.items }' }], resourceRefId: 'store', type: 'rest', ...words })
    const ctx = makeCtx()
    await dispatchAction(action, { customPayload: { items: ['a', 'b'] }, resourcesRefs: refs() }, ctx)
    expect(successShown(ctx).description).toBe('Condiviso. Ha effetto entro pochi secondi.')
  })

  it('English viewer: the English text; no key: the literal', async () => {
    await setLocale('en')
    const ctx = makeCtx()
    await dispatchAction(resolved({ headers: [], id: 'a3', ops: [{ payload: { kind: 'Secret' }, resourceRefId: 'store' }], resourceRefId: 'store', type: 'rest', ...words }), { customPayload: {}, resourcesRefs: refs() }, ctx)
    expect(successShown(ctx).description).toBe('Shared. It takes effect within a few seconds.')
    const ctx2 = makeCtx()
    await dispatchAction(resolved({ headers: [], id: 'a4', ops: [{ payload: { kind: 'Secret' }, resourceRefId: 'store' }], resourceRefId: 'store', successMessage: 'Only a literal.', type: 'rest' }), { customPayload: {}, resourcesRefs: refs() }, ctx2)
    expect(successShown(ctx2).description).toBe('Only a literal.')
  })
})
