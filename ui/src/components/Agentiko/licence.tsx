/**
 * Whether the agent is LICENSED on this install — distinct from `reachable` (usable right now).
 *
 * Agentiko is the licensed part of the portal. The licence is the installer's existing switch:
 * an agent endpoint is configured AND `AGENTIKO_AVAILABLE` (read through `agentikoConfig`) is not `"false"` (the installer sets
 * it when agents are not deployed or not licensed). Without a licence the agent stays VISIBLE but
 * locked — the header toggle shows a lock and opens the rail on an "Activate licence" panel, and
 * every `intent: agentiko` button is drawn locked — so the capability is discoverable.
 *
 * Its own module, not AgentikoProvider: the Button widget reads it, renders in tests without a
 * provider, and four test files stub AgentikoProvider wholesale (see copy.ts) — a hook exported
 * from a stubbed module arrives `undefined`. Outside a provider the agent counts as licensed, so a
 * widget rendered on its own keeps its full look.
 */
import { createContext, useContext, type ReactNode } from 'react'

import { agentikoConfig } from '../../context/agentikoConfig'
import type { Config } from '../../context/ConfigContext'

import type { CreditPhase, LlmCredit } from './llmCredit'
import { useAgentikoCredit } from './useAgentikoCredit'

export const AgentikoLicenceContext = createContext<boolean | null>(null)

export const useAgentikoLicensed = (): boolean => useContext(AgentikoLicenceContext) ?? true

/**
 * Whether the agent is LICENSED and the probe has ANSWERED that it cannot be driven (the probe failed, or a real turn
 * was refused): the state in which every agent entry point is drawn disabled, with its reason. Not while the first
 * probe is still out (`checking`: nothing has failed, and a control must not flash disabled on every page load), and
 * never without a licence (that is the locked upsell). Here for the same reason as the licence: outside a provider it
 * is `false`, so a widget rendered on its own keeps its full look.
 */
export const AgentikoUnreachableContext = createContext(false)

export const useAgentikoUnreachable = (): boolean => useContext(AgentikoUnreachableContext)

/**
 * Why a licensed, reachable agent still cannot take a turn: the tenant's LLM credit is suspended. The words the rail's credit
 * notice uses ("Credit used up. …"), or undefined while it is not. Read ONCE at app level (AgentikoProvider) and drawn on every
 * agent entry point exactly like the unreachable lock; outside a provider it is undefined, so a widget on its own keeps its look.
 */
export const AgentikoCreditNoteContext = createContext<string | undefined>(undefined)

/** The credit state AgentikoAccess read, for the rail; null outside a provider, where the rail reads it itself. */
export const AgentikoCreditStateContext = createContext<{ credit: LlmCredit; phase: CreditPhase } | null>(null)

export const useAgentikoCreditState = (): { credit: LlmCredit; phase: CreditPhase } | null => useContext(AgentikoCreditStateContext)

export const useAgentikoCreditNote = (): string | undefined => useContext(AgentikoCreditNoteContext)

/**
 * The licence as config.json states it: an agent endpoint is configured and `AGENTIKO_AVAILABLE` is not
 * `"false"`. For what is decided outside AgentikoProvider (the tab's icon); the provider also counts
 * the dev-only echo transport as an endpoint.
 */
export const licensedByConfig = (api: Partial<Config['api']> | null | undefined): boolean =>
  Boolean(agentikoConfig(api, 'API_BASE_URL')) && agentikoConfig(api, 'AVAILABLE') !== 'false'

/** Where "Activate licence" leads. */
export const AGENTIKO_LICENCE_URL = 'https://agentiko.eu/'

/**
 * What the agent entry points outside the provider's own tree (the Button widget) read: whether the agent is licensed,
 * and whether the probe has answered that a licensed agent cannot be driven. Both are here, not in the provider, for
 * the reason licence.ts gives: a widget renders in tests without a provider, and tests stub the provider module.
 *
 * `unreachable` is false while the first probe is still out (`checking`): nothing has failed, so no control is drawn
 * disabled on every page load.
 */
export const AgentikoAccess = ({ checking, children, licensed, open = false, reachable }: { checking: boolean; children: ReactNode; licensed: boolean; open?: boolean; reachable: boolean }) => {
  // The tenant's LLM credit, read ONCE for the whole app: the rail holds Send on it (it takes it from this context, not a second read),
  // and every entry point outside the rail is drawn locked with its reason while it is suspended.
  const { note, state } = useAgentikoCredit({ licensed, open })

  return (
    <AgentikoLicenceContext.Provider value={licensed}>
      <AgentikoUnreachableContext.Provider value={licensed && !reachable && !checking}>
        <AgentikoCreditNoteContext.Provider value={licensed ? note : undefined}>
          <AgentikoCreditStateContext.Provider value={state}>{children}</AgentikoCreditStateContext.Provider>
        </AgentikoCreditNoteContext.Provider>
      </AgentikoUnreachableContext.Provider>
    </AgentikoLicenceContext.Provider>
  )
}
