/**
 * A navigate is never silent: it ran, was refused with a sentence, waited for the Builders and then ran
 * or was refused, or was dropped with a link — and the model hears every one that did not run.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { BuildersStatus } from '../../builders/builderRegistry'

import { selectProposalsToRun } from './actionBridge'
import { chipOutcome, checkClaims } from './claimCheck'
import { clearComposeRefusals, getComposeRefusals } from './composeRequest'
import { droppedNavigateChips, navigateRefusedChip, setNavigateMenuRoutes, settleRoute, type RouteSettleDeps } from './navigateOutcome'
import { collectTurnActions } from './useClaimCheck'
import { READONLY_VERB_REGISTRY } from './verbRegistry'

const BUILDER = '/portal-builder/compose'

/** A registry the test can answer: `answer` settles a loading read and mounts `mounted` routes. */
const fixture = (initial: BuildersStatus['state'], patterns: string[]) => {
  let status: BuildersStatus = initial === 'failed' ? { reason: 'boom', state: 'failed' } : { state: initial }
  let table = [...patterns]
  const listeners = new Set<() => void>()
  const deps: RouteSettleDeps = {
    isBuilderPath: (pathname) => pathname.startsWith('/portal-builder') || pathname.startsWith('/blueprint-builder'),
    patterns: () => table,
    status: () => status,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    yieldToRender: () => Promise.resolve(),
  }
  const answer = (next: BuildersStatus, mounted: string[] = []) => {
    status = next
    table = [...table, ...mounted]
    listeners.forEach((listener) => { listener() })
  }
  return { answer, deps }
}

beforeEach(() => {
  clearComposeRefusals()
  setNavigateMenuRoutes([])
})

describe('settleRoute', () => {
  it('ran: a route in the table is known at once', async () => {
    expect(await settleRoute('/compositions?x=1', fixture('loaded', ['/compositions']).deps)).toBe('known')
  })

  it('refused-unknown: a route no page serves is unknown, without waiting', async () => {
    expect(await settleRoute('/admin', fixture('loading', ['/compositions']).deps)).toBe('unknown')
  })

  it('pending-then-ran: a builder route waits for the read, then is known once it mounts', async () => {
    const { answer, deps } = fixture('loading', ['/compositions'])
    const verdict = settleRoute(BUILDER, deps)
    answer({ state: 'loaded' }, [BUILDER])
    expect(await verdict).toBe('known')
  })

  it('pending-then-refused: the read answers without that Builder, so it is unknown', async () => {
    const { answer, deps } = fixture('loading', ['/compositions'])
    const verdict = settleRoute(BUILDER, deps)
    answer({ state: 'loaded' })
    expect(await verdict).toBe('unknown')
  })

  it('pending-then-refused: a failed read says so', async () => {
    const { answer, deps } = fixture('loading', ['/compositions'])
    const verdict = settleRoute(BUILDER, deps)
    answer({ reason: 'boom', state: 'failed' })
    expect(await verdict).toBe('builders-failed')
  })

  it('a read that has not started is refused as not read, not waited on forever', async () => {
    expect(await settleRoute(BUILDER, fixture('idle', ['/compositions']).deps)).toBe('builders-not-read')
  })
})

describe('the refusal reaches the person and the model', () => {
  it('names the page and why, counts as refused, and rides the next envelope', () => {
    const chip = navigateRefusedChip('/nope', 'unknown')
    expect(chip.label).toContain('/nope')
    expect(chip.label).toContain('isn’t available here')
    expect(chipOutcome(chip)).toBe('refused')
    expect(getComposeRefusals()?.[0]).toMatchObject({ tried: 'navigate to /nope' })
    expect(getComposeRefusals()?.[0].reason).toContain('did NOT open')
  })

  it('an unknown route through the verb refuses with that chip', async () => {
    const handleAction = vi.fn()
    const chip = await READONLY_VERB_REGISTRY.navigate.apply(
      { route: '/nope', verb: 'navigate' },
      { handleAction, routePatterns: ['/compositions'] },
    )
    expect(handleAction).not.toHaveBeenCalled()
    expect(chip?.refused).toBe(true)
    expect(chip?.label).toContain('/nope')
  })

  it('a known route runs, dispatches, and retires a standing refusal for it', async () => {
    navigateRefusedChip('/compositions', 'unknown')
    const handleAction = vi.fn()
    const chip = await READONLY_VERB_REGISTRY.navigate.apply(
      { route: '/compositions', verb: 'navigate' },
      { handleAction, routePatterns: ['/compositions'] },
    )
    expect(handleAction).toHaveBeenCalledOnce()
    expect(chip?.refused).toBeUndefined()
    expect(getComposeRefusals()).toBeNull()
  })
})

describe('dropped by the one-action rule', () => {
  const navigate = { route: BUILDER, verb: 'navigate' }
  const preview = { verb: 'previewPage', widgets: [] }

  it('is shown as not run, with a link, and told to the model', () => {
    const proposals = [preview, navigate]
    const toRun = selectProposalsToRun(proposals, [])
    expect(toRun).toEqual([preview])
    const [chip] = droppedNavigateChips(proposals, toRun)
    expect(chip).toMatchObject({ dropped: true, navigateTo: BUILDER, refused: true, verb: 'navigate' })
    expect(chip.label).toContain('Did not open')
    expect(getComposeRefusals()?.[0].reason).toContain('only one action runs per reply')
  })

  it('counts once, as dropped, for the claim check', () => {
    const proposals = [preview, navigate]
    const toRun = selectProposalsToRun(proposals, [])
    const chips = droppedNavigateChips(proposals, toRun)
    const actions = collectTurnActions({ chips, proposals, toRun, tracked: [] })
    expect(actions.filter((action) => action.verb === 'navigate')).toEqual([{ outcome: 'dropped', verb: 'navigate' }])
    expect(checkClaims('I opened the Portal Builder.', actions)[0]).toMatchObject({ family: 'navigate', outcome: 'dropped' })
  })

  it('a navigate that ran, or repeats one that ran, is not reported as dropped', () => {
    const proposals = [navigate, { ...navigate }]
    expect(droppedNavigateChips(proposals, selectProposalsToRun(proposals, []))).toEqual([])
  })
})

describe('pages are named by their title, not their address', () => {
  const titled = [{ path: BUILDER, resourceRefId: 'x', title: 'Portal Builder' }]

  it('a refusal names the page by the title the portal knows', () => {
    setNavigateMenuRoutes(titled)
    const chip = navigateRefusedChip(`${BUILDER}?x=1`, 'builders-failed')
    expect(chip.label).toContain('Portal Builder')
    expect(chip.label).not.toContain('/portal-builder')
  })

  it('a refusal for an unknown route falls back to the path, in backticks for the rail to draw as code', () => {
    expect(navigateRefusedChip('/nope', 'unknown').label).toContain('`/nope`')
  })

  it('a dropped navigate carries its title for the Open link; with none, only the path', () => {
    setNavigateMenuRoutes(titled)
    const proposals = [{ route: BUILDER, verb: 'navigate' }, { verb: 'previewPage' }]
    const [chip] = droppedNavigateChips(proposals, [proposals[1]] as never)
    expect(chip.pageTitle).toBe('Portal Builder')
    expect(chip.label).toContain('Portal Builder')
    const unknown = [{ route: '/page-builder', verb: 'navigate' }, { verb: 'previewPage' }]
    const [bare] = droppedNavigateChips(unknown, [unknown[1]] as never)
    expect(bare.pageTitle).toBeUndefined()
    expect(bare.label).toContain('`/page-builder`')
  })
})
