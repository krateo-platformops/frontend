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
import { createContext, useContext } from 'react'

import { agentikoConfig } from '../../context/agentikoConfig'
import type { Config } from '../../context/ConfigContext'

export const AgentikoLicenceContext = createContext<boolean | null>(null)

export const useAgentikoLicensed = (): boolean => useContext(AgentikoLicenceContext) ?? true

/**
 * The licence as config.json states it: an agent endpoint is configured and `AGENTIKO_AVAILABLE` is not
 * `"false"`. For what is decided outside AgentikoProvider (the tab's icon); the provider also counts
 * the dev-only echo transport as an endpoint.
 */
export const licensedByConfig = (api: Partial<Config['api']> | null | undefined): boolean =>
  Boolean(agentikoConfig(api, 'API_BASE_URL')) && agentikoConfig(api, 'AVAILABLE') !== 'false'

/** Where "Activate licence" leads. */
export const AGENTIKO_LICENCE_URL = 'https://agentiko.eu/'
