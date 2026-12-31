/**
 * What the command palette lists, as plain data: the rows, their order, and what each one does.
 *
 * Kept out of the component so the decisions that matter (which pages a person may open, what is
 * kept as "recent", which row is always last) are pure functions with their own tests.
 *
 * Nothing here is fetched. Pages come from the route table the shell already holds (`menuRoutes`:
 * only what the person's navigation lets them open), recents are kept in this browser only, and
 * actions are the few the shell itself can run. Resource hits arrive from the search typeahead.
 */
import type { AppRoute } from '../../context/RoutesContext'
import { mayWritePersonalData } from '../../utils/signInSession'

import type { SearchHit } from './useSearchTypeahead'

/** The row kinds. The type word and icon shown on a row follow from the kind (and, for a
 * resource, from the type the search returned). */
export type PaletteKind = 'action' | 'page' | 'recent' | 'resource' | 'seeAll'

/** What choosing a row does: go to an address, or run one of the shell's own actions. */
export type PaletteTarget =
  | { action: 'sign-out' }
  | { link: string }

export interface PaletteRow {
  id: string
  kind: PaletteKind
  /** The resource type the search returned ("composition"), for the row's word and icon. */
  resourceType?: string
  /** What the search says about the resource's state, when it needs a look ("Drifting"): its words, their catalog key and the colour name. */
  state?: { color?: string; key?: string; text: string }
  subtitle?: string
  target: PaletteTarget
  title: string
  /** When a recent row was opened (epoch ms), for "Opened 2d ago". */
  openedAt?: number
}

export const RECENT_STORAGE_KEY = 'krateo-palette-recent'
export const RECENT_MAX = 5

/** Routes that are not pages to list: the search page itself (the last row already reaches it) and
 * any address with a parameter in it (a detail page needs a name the palette cannot invent). */
const isListablePath = (path: string): boolean => (
  path.startsWith('/') && path !== '/' && path !== '/search' && !/[:{}*]/.test(path)
)

/** The pages the person's navigation lets them open: one row per labelled route, in nav order. */
export const pageRowsOf = (routes: readonly AppRoute[]): PaletteRow[] => {
  const seen = new Set<string>()
  const rows: PaletteRow[] = []
  for (const route of routes) {
    const title = route.title?.trim()
    if (!title || !isListablePath(route.path) || seen.has(route.path)) { continue }
    seen.add(route.path)
    rows.push({ id: `page:${route.path}`, kind: 'page', ...(route.group ? { subtitle: route.group } : {}), target: { link: route.path }, title })
  }
  return rows
}

/** Creating a composition starts from a blueprint (pick one, then fill its form), so the action opens the
 * Blueprints page, and only when the person's navigation has it. */
export const CREATE_COMPOSITION_ROUTE = '/blueprints'

export interface ActionLabels {
  create: string
  signOut: string
}

/** The shell's own actions. An action that needs a page the person cannot open is left out, never
 * shown disabled: the palette is a place to act, not to read about what is not available. */
export const actionRowsOf = (routes: readonly AppRoute[], labels: ActionLabels): PaletteRow[] => {
  const rows: PaletteRow[] = []
  if (routes.some((route) => route.path === CREATE_COMPOSITION_ROUTE)) {
    rows.push({ id: 'action:create-composition', kind: 'action', target: { link: CREATE_COMPOSITION_ROUTE }, title: labels.create })
  }
  rows.push({ id: 'action:sign-out', kind: 'action', target: { action: 'sign-out' }, title: labels.signOut })
  return rows
}

/** Rows that match a typed term: a case-insensitive substring of the title. */
export const matching = (rows: readonly PaletteRow[], term: string): PaletteRow[] => {
  const needle = term.trim().toLowerCase()
  return needle ? rows.filter((row) => row.title.toLowerCase().includes(needle)) : [...rows]
}

/** Only hits the person can open. The search sends one it may not open with an empty link; listing it
 * would be a row that does nothing, so it is left out (and not counted). */
export const resourceRowsOf = (hits: readonly SearchHit[]): PaletteRow[] => hits.flatMap((hit, index) => (
  hit.link
    ? [{ id: `resource:${hit.link}:${index}`, kind: 'resource' as const, resourceType: hit.type, ...(hit.state ? { state: { color: hit.stateColor, key: hit.stateKey, text: hit.state } } : {}), subtitle: hit.subtitle, target: { link: hit.link }, title: hit.title }]
    : []
))

// ── Recent: this browser only ──────────────────────────────────────────────────────────────────

interface StoredRecent { at: number; link: string; subtitle?: string; title: string; type?: string }

const isStoredRecent = (value: unknown): value is StoredRecent => {
  const row = value as Partial<StoredRecent> | null
  return typeof row === 'object' && row !== null && typeof row.link === 'string' && row.link !== ''
    && typeof row.title === 'string' && typeof row.at === 'number'
}

const readStored = (): StoredRecent[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isStoredRecent) : []
  } catch { return [] }
}

/** The resources the person opened from the palette, newest first. */
export const recentRows = (): PaletteRow[] => readStored().slice(0, RECENT_MAX).map((item) => ({
  id: `recent:${item.link}`,
  kind: 'recent',
  openedAt: item.at,
  resourceType: item.type,
  subtitle: item.subtitle,
  target: { link: item.link },
  title: item.title,
}))

/** Remember a resource the person opened. One entry per address, newest first, at most RECENT_MAX.
 * Sign-out clears localStorage, so these never reach the next person at this browser. */
export const rememberRecent = (row: PaletteRow, at: number): void => {
  if (row.kind !== 'resource' && row.kind !== 'recent') { return }
  if (!('link' in row.target) || !row.target.link) { return }
  const { link } = row.target
  const next: StoredRecent = { at, link, subtitle: row.subtitle, title: row.title, type: row.resourceType }
  const kept = [next, ...readStored().filter((item) => item.link !== link)].slice(0, RECENT_MAX)
  if (!mayWritePersonalData()) { return }
  try { localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(kept)) } catch { /* private mode: no recents */ }
}

/** The icon for a row, from its kind and (for a resource) the type the search returned. */
export const iconOf = (row: PaletteRow): string => {
  if (row.kind === 'page') { return 'table-columns' }
  if (row.kind === 'action') { return row.target && 'action' in row.target ? 'right-from-bracket' : 'plus' }
  if (row.kind === 'seeAll') { return 'magnifying-glass' }
  switch (row.resourceType?.toLowerCase()) {
    case 'composition': return 'cube'
    case 'blueprint': return 'file-lines'
    case 'cluster': return 'server'
    case 'incident': return 'triangle-exclamation'
    default: return 'file'
  }
}
