import type { RowAction } from '../../components/RowActions'
import { resolveMessage, type MessageParams } from '../../i18n'
import { formatTime, type TimeForm, timeFormOf, toInstant } from '../../utils/dateFormat'

/**
 * Generic item → row mapping for the List/Feed widget. This is the seam that
 * lets a *list of anything* render as rows, instead of a domain-locked widget:
 * each row slot is a template string with `{dot.path}` placeholders resolved
 * against the item. `{a|b|c}` picks the first non-empty path (fallbacks).
 */

export type RowSlot = 'primaryText' | 'secondaryText' | 'subPrimaryText' | 'subSecondaryText'

/**
 * A per-row action entry (kebab `⋯` item or button). `actionId` references an action defined in
 * the List's `widgetData.actions` (the canonical action map); firing it passes the row's
 * data as the action payload, so one shared action definition serves every row. Shared with
 * Table's `rowActions` (components/RowActions).
 */
export type { RowAction }

export interface ColorSpec {
  /** Literal palette color, or a `{path}` resolved against the item. */
  value?: string
  /** Map a resolved value to a palette color (e.g. { Normal: 'blue', Warning: 'orange' }). */
  map?: Record<string, string>
  default?: string
}

/**
 * A per-row horizontal bar — the reconciliation-rail row. An antd Progress line whose
 * percent + stroke colour are resolved per item (colour routes through getColorCode),
 * optionally in the Petrol `rail` variant (CSS hatch + amber target-tick).
 */
export interface BarSpec {
  /** `{path}` to a 0–100 number (e.g. `{healthPercent}`). */
  percent?: string
  /** Stroke colour — palette name, `{path}`, or `map` (e.g. state → cyan/magenta/amber). */
  color?: ColorSpec
  /** Optional trailing `{path}` label (e.g. the % text or `7/7`). */
  label?: string
  /**
   * The name of a field of each item that holds a catalog message KEY for the label, so a count the data builds ("5 · 3 need attention")
   * reads in the viewer's language. A non-empty string there makes the bar show that message, filled from `labelParamsField`;
   * `label` is the text shown where the catalog has no entry for the key and where the item has no key.
   */
  labelKeyField?: string
  /** With `labelKeyField`: the name of a field of each item holding the ICU values of that message (an object, or the JSON text of one). */
  labelParamsField?: string
  /**
   * `{path}` tooltip text on the label, shown on hover or focus (e.g. why a rail row reads
   * "No signal"). Same shape as `status.tooltip` on the card variant. Empty → no tooltip.
   */
  tooltip?: string
  /** `line` (plain) or `rail` (hatched diff + amber target-tick variant). */
  variant?: 'line' | 'rail'
}

/**
 * An at-a-glance status indicator — a single Font Awesome glyph (with an optional tooltip)
 * rendered top-right of the `card` rowVariant. Each field is a `{path}` resolved per item;
 * the raw-value → glyph/colour mapping is computed server-side (jq in the RESTAction), so the
 * widget stays strongly typed and nothing is hardcoded here. Used e.g. to surface a
 * CompositionDefinition's `Ready` condition on a blueprint card.
 */
export interface StatusSpec {
  /** `{path}` to the resolved Font Awesome icon name (e.g. `{readyIcon}`). */
  icon?: string
  /** `{path}` to the resolved palette colour (e.g. `{readyColor}`). */
  color?: string
  /** `{path}` tooltip text shown on hover (e.g. `{readyReason}`). */
  tooltip?: string
  /**
   * The name of a field of each item that holds a catalog message KEY for the tooltip, so a tooltip the data builds ("Installed · v2.2")
   * reads in the viewer's language. A non-empty string there makes the tooltip that message, filled from `tooltipParamsField`;
   * `tooltip` is the text shown where the catalog has no entry for the key and where the item has no key.
   */
  tooltipKeyField?: string
  /** With `tooltipKeyField`: the name of a field of each item holding the ICU values of that message (an object, or the JSON text of one). */
  tooltipParamsField?: string
}

export interface ItemTemplate {
  /**
   * A term to emphasise in the row's text slots (primaryText, secondaryText, subPrimaryText, subSecondaryText): each
   * case-insensitive occurrence is drawn in a `<mark>`. A `{path}` template resolved against the item, like a slot (so it
   * can name a field the data source copied from the page's extras), or a literal. Text stays text.
   */
  highlightTerm?: string
  /** Which text slots `highlightTerm` marks. Absent: `primaryText` only, so a type pill or a status word is not marked. */
  highlightSlots?: RowSlot[]
  primaryText?: string
  secondaryText?: string
  subPrimaryText?: string
  subSecondaryText?: string
  /**
   * Per-item catalog messages for the row's words, so text the data builds is in the viewer's language. For each
   * slot, `<slot>KeyField` names the field of the item that holds a catalog message KEY and `<slot>ParamsField` the
   * field holding its ICU values (an object, or the JSON text of one). Where the item's key is a non-empty string
   * the slot shows that message; the slot's own template is the fallback text where the catalog has no entry, and
   * what is shown where the item has no key. A slot written in a time `format` stays a time.
   */
  primaryTextKeyField?: string
  primaryTextParamsField?: string
  secondaryTextKeyField?: string
  secondaryTextParamsField?: string
  subPrimaryTextKeyField?: string
  subPrimaryTextParamsField?: string
  subSecondaryTextKeyField?: string
  subSecondaryTextParamsField?: string
  descriptionKeyField?: string
  descriptionParamsField?: string
  /** Longer body line (2-line clamp) — only rendered by the `card` rowVariant (e.g. a catalog tile description). */
  description?: string
  /** Card-footer call-to-action cue (e.g. "Configure") shown at the footer-left when the `card` is clickable (`navigateTo`) — rendered as mono amber text + a sliding arrow (a navigation hint, NOT a button). */
  cardCta?: string
  /** `cardCta` from the item's own catalog key: the field holding the key, and the field holding its ICU values (as for the row's text slots). `cardCta` is the fallback. */
  cardCtaKeyField?: string
  cardCtaParamsField?: string
  /**
   * `inline`: a default row draws `subPrimaryText` on the title's own line after a middle dot ("Name · Met"), not on the line under it.
   * Unset or `below`: under the title, as it always was.
   */
  subPrimaryPlacement?: 'below' | 'inline'
  /**
   * A separate slot at the row's end, after `subSecondaryText` (a version beside the namespace): a `{path}` template. Its own catalog
   * words, as the row's text slots have: `trailingTextKeyField` names the item's field holding the key, `trailingTextParamsField`
   * the one holding its ICU values; `trailingText` is the fallback text.
   */
  trailingText?: string
  trailingTextKeyField?: string
  trailingTextParamsField?: string
  /**
   * A second, smaller line under a card's `description`, in the secondary colour (what a tile creates, under its sentence): a `{path}` template, only rendered by
   * the `card` rowVariant. It has its own catalog words as the text slots have: `descriptionNoteKeyField` names the item's field holding the key,
   * `descriptionNoteParamsField` the one holding its ICU values; `descriptionNote` is the fallback text. It is not clamped with the description, so a long description
   * never hides it. Unset: the card is drawn exactly as before.
   */
  descriptionNote?: string
  descriptionNoteKeyField?: string
  descriptionNoteParamsField?: string
  /**
   * A short status sentence about the row (why a card is gray or red), a line of its own between a card's `description` and its `descriptionNote`, in the secondary
   * colour: a `{path}` template, only rendered by the `card` rowVariant. Its own catalog words as `descriptionNote` has: `statusNoteKeyField` names the item's field
   * holding the key, `statusNoteParamsField` the one holding its ICU values; `statusNote` is the fallback text. A time token in it resolves as in `description`.
   * Unset or empty: the card is drawn exactly as before.
   */
  statusNote?: string
  statusNoteKeyField?: string
  statusNoteParamsField?: string
  /**
   * Which item field holds which catalog words, for what a row action reads from the item (a drawer's title, a confirmation's sentence): the key is
   * the item's field name, `keyField` names the item's field holding the catalog key for it, `paramsField` the one holding the ICU values. The action
   * then gets the words in the viewer's language where the item holds the English text, as a Table's translated cell does. Unset: the item as it is.
   */
  fieldKeys?: Record<string, { keyField: string; paramsField?: string }>
  /**
   * Where a default row draws `subSecondaryText`: `right` (the end of the row; unset is the same), `left` (under `subPrimaryText`) or `detail`
   * (under `subPrimaryText` as a detail line: smaller, after an arrow, in the message's own ink; the row's end text moves to the title's line).
   */
  subSecondaryPlacement?: 'left' | 'right' | 'detail'
  /** `true`: a default row with no actions keeps the width of the widest action set in the list. Unset: it does not. */
  reserveActionSlot?: boolean
  /** Icon name (font awesome), or a `{path}`. */
  icon?: string
  /** antd Typography's `strong`: `false` draws a default row's primary text at regular weight (a sentence), unset keeps it bold (a title). */
  primaryTextStrong?: boolean
  /**
   * How the leading indicator is presented:
   * - `avatar` (default): solid colored disc + a glyph in the avatar ink (white; dark ink in dark mode);
   * - `tile`: soft-tint rounded square + colored glyph (catalog/list rows);
   * - `dot`: small solid status dot with a soft halo, no glyph (event/status feeds).
   */
  iconVariant?: 'avatar' | 'tile' | 'dot' | 'inline'
  /** statistic rowVariant: the tile's antd Card `variant` (default outlined). */
  tileVariant?: 'outlined' | 'borderless'
  /** statistic rowVariant: `eyebrow` draws the title as a small uppercase mono label (default: the body-size bold title). */
  tileTitleVariant?: 'default' | 'eyebrow'
  /** statistic rowVariant: `true` draws a thin vertical divider between neighbouring tiles. */
  tileDividers?: boolean
  /** statistic rowVariant: `compact` draws a smaller number and tighter padding. */
  tileSize?: 'default' | 'compact'
  /**
   * statistic rowVariant: links inside the caption (`subPrimaryText`). `token` is written in the caption as `{token}`;
   * `label` and `href` are `{path}` templates resolved against the item. An entry whose label or href resolves empty draws nothing.
   * With `actionId` (an id in the Listy's `actions`) the word runs that action with the item as payload instead of navigating.
   */
  subPrimaryTextLinks?: { token: string; label: string; href?: string; actionId?: string }[]
  /**
   * statistic rowVariant: `{path}` to a boolean the RESTAction computes. `true` draws the border in the
   * tile's `color`; anything else is the neutral border. The tile never decides from its own value, so
   * it knows nothing about what it counts. Absent: the border follows `color`, as before this field.
   */
  highlight?: string
  color?: ColorSpec
  /**
   * Per-slot value formatting (utils/dateFormat), for a slot whose value is an ISO time: `age` ("7 weeks"),
   * `ago` ("52 minutes ago"), `moment` ("4 Nov, 11:10"), `date` ("4 Nov"), in the viewer's zone with the
   * full date on hover. `relative` is the older name for `age`, `datetime` for `moment`; `text` verbatim.
   */
  formats?: Partial<Record<RowSlot, 'text' | 'age' | 'ago' | 'moment' | 'date' | 'datetime' | 'relative'>>
  /**
   * `card` rowVariant: a line above the footer saying which version is installed and, when another is on offer, which ("Installed here
   * 1.3.0 · update 1.4.0"). `version` and `latest` are `{path}` templates over the item. Drawn only when `version` resolves non-empty;
   * the update half only when `latest` resolves non-empty and differs from it. The words come from the catalog, in the viewer's language.
   */
  cardInstalled?: { version: string; latest?: string }
  /**
   * A second pill beside `secondaryText` when that is a tag (a search hit's state beside its type): `text` is a
   * `{path}` template and `color` resolves per item like the row's own. It is drawn only when `text` resolves
   * non-empty, so a row with no state shows one pill, as before.
   */
  /** `textKeyField` / `textParamsField`: the item's catalog key for the pill's words, and its ICU values (as for the row's text slots); `text` is the fallback. */
  extraTag?: { text?: string; textKeyField?: string; textParamsField?: string; color?: ColorSpec }
  /**
   * The colour of `secondaryText` when it is a tag (a search hit's type pill), apart from the row's own `color`, which is the dot's.
   * Absent: the pill takes the row's colour, as it always did. Set it to a literal or a map to keep a pill neutral while the dot and
   * the state carry the colour.
   */
  secondaryTextColor?: ColorSpec
  /**
   * A link at the row's right-hand end that goes somewhere of its own, apart from the whole-row `navigateTo`
   * ("Open in Marketplace →", a prerequisite's blueprint). `linkText` is the words (`{path}` placeholders
   * resolve against the item), `linkTo` the destination (`{path}` template: an in-app route, or an http(s)
   * URL that opens in a new tab). Drawn only when both resolve non-empty.
   */
  linkText?: string
  linkTo?: string
  /** Render `secondaryText` as a soft-tint Tag pill (e.g. a category) rather than plain text. */
  secondaryTextAsTag?: boolean
  /** Render `subPrimaryText` as a small mono bordered pill (e.g. an event's involvedObject `Kind/name` ref). */
  subPrimaryTextMono?: boolean
  /** One line each for primaryText and subPrimaryText, the full text in a tooltip (P19). */
  ellipsis?: boolean
  /**
   * Per-item navigation target — a `{path}` template resolved against the item
   * (e.g. `{link}` or `/compositions/{metadata.namespace}/{metadata.name}`). When it
   * resolves non-empty the row becomes clickable and navigates there (SPA route).
   * The per-row action slice of the action envelope — drives clickable catalogs
   * (Marketplace tiles → create route) and search results.
   */
  navigateTo?: string
  /**
   * Per-row action menu (kebab `⋯`): side-effectful actions for the row, each referencing
   * an action id in the List's `widgetData.actions`, fired with the row as payload. Static
   * descriptors (same menu on every row); the row's data flows in at click time. Distinct
   * from `navigateTo`, which is the whole-row click.
   */
  rowActions?: RowAction[]
  /**
   * How the default row presents `rowActions`: `menu` (the kebab, default) or `buttons` —
   * antd Buttons at the row's end, first primary, for lists whose rows each carry a verb the
   * person came to do (e.g. Resume / Discard on a draft). The whole-row click is unchanged.
   */
  rowActionsDisplay?: 'menu' | 'buttons'
  /** Per-row horizontal Progress bar — the reconciliation-rail row. */
  bar?: BarSpec
  /** At-a-glance status glyph (top-right of the `card` rowVariant) — e.g. a blueprint's Ready condition. */
  status?: StatusSpec
  /**
   * Row layout: `default` (antd List.Item.Meta — avatar + stacked title/description),
   * `tree` (a tight single-line mono row: status dot + primaryText
   * + muted inline subPrimaryText + right-aligned colored secondaryText — the detail
   * Relations "composed children" tree), or `card` (a full antd Card tile — icon-tile +
   * name + version badge (subPrimaryText) + category tag (secondaryText) + description +
   * a footer of `rowActions` rendered as visible buttons — the Marketplace catalog grid),
   * or `chip` (a compact navigable filter pill — `primaryText` label + optional `count`,
   * solid/amber when the item's `active` is true, a remove control when its `removable` is true;
   * the data-driven facet chips and a filter bar's active filters), or `statistic` (one tile of a
   * stats strip — an antd Card holding an antd Statistic: `primaryText` the title, `secondaryText`
   * the value, `subPrimaryText` a secondary caption, `color` tinting the value ONLY when it
   * resolves, so the healthy majority stays neutral).
   */
  rowVariant?: 'default' | 'tree' | 'card' | 'chip' | 'statistic'
}

export interface ResolvedBar {
  percent: number
  color: string
  label: string
  /** Resolved label tooltip (empty string → no tooltip). */
  tooltip: string
  variant: 'line' | 'rail'
}

export interface ResolvedStatus {
  /** Resolved Font Awesome icon name (empty string → no glyph rendered). */
  icon: string
  /** Resolved palette colour. */
  color: string
  /** Resolved tooltip text (empty string → no tooltip). */
  tooltip: string
}

export interface ResolvedRow {
  /** The resolved `highlightTerm`; empty when the template names none. */
  highlightTerm: string
  /** The slots the term is marked in. */
  highlightSlots: readonly RowSlot[]
  primaryText: string
  secondaryText: string
  subPrimaryText: string
  subSecondaryText: string
  /** The resolved `cardInstalled`: absent when the template names none or its version resolves empty. */
  cardInstalled?: { version: string; latest: string }
  /** The resolved `trailingText`: empty when the template names none or it resolves empty. */
  trailingText: string
  /** The resolved `descriptionNote`: empty when the template names none or it resolves empty. */
  descriptionNote: string
  /** The resolved `statusNote`: empty when the template names none or it resolves empty. */
  statusNote: string
  description: string
  cardCta: string
  icon: string
  color: string
  /** The secondary pill's own colour; absent when the template sets no `secondaryTextColor` (the pill then takes `color`). */
  secondaryTextColor?: string
  /** Resolved navigation target (empty string when the row is not clickable). */
  navigateTo: string
  /** Resolved second pill (absent when the template has no `extraTag` or its text resolves empty). */
  extraTag?: { text: string; color: string }
  /** Resolved right-hand link (absent unless both its words and its destination resolve). */
  link?: { text: string; to: string }
  /** Resolved per-row bar (absent when the template has no `bar`). */
  bar?: ResolvedBar
  /** Resolved status glyph (absent when the template has no `status`). */
  status?: ResolvedStatus
  /**
   * The slots written in a time form, with the ISO value they came from: ListView puts the full date on
   * their hover and focus (components/TimeText). A slot whose value is not a time is not here.
   */
  times: Partial<Record<RowSlot, { form: TimeForm; value: string }>>
  /** The caption's links by placeholder name, those whose words and destination both resolved. */
  subPrimaryLinks: Record<string, { actionId?: string; text: string; to?: string }>
}

export const resolvePath = (item: unknown, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), item)

/**
 * Render a resolved value as template text. `resolvePath` returns `unknown`, so each case is
 * spelled out: primitives stringify as themselves, everything else goes through JSON, which
 * keeps an object, array or class instance from rendering as `[object Object]`.
 */
const stringifyValue = (value: unknown): string => {
  if (typeof value === 'string') { return value }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') { return String(value) }
  return JSON.stringify(value) ?? ''
}

/**
 * Replace `{path}` / `{a|b|c}` placeholders with the first non-empty resolved value. Literal text is kept.
 *
 * Only the innermost braces are a placeholder, so a template can put a resolved value inside a time token
 * (components/TimeText/withTimeTokens): `Opened {ago:{openedAt}}` resolves to `Opened {ago:2026-11-25T14:08:00Z}`,
 * which ListView writes as "Opened 52 minutes ago", in the viewer's zone, the full date on hover.
 */
export const interpolate = (template: string | undefined, item: unknown, keep?: ReadonlySet<string>): string => {
  if (!template) { return '' }
  return template.replace(/\{([^{}]+)\}/g, (match, expression: string) => {
    if (keep?.has(expression)) { return match }
    for (const path of expression.split('|')) {
      const value = resolvePath(item, path.trim())
      if (value !== undefined && value !== null && value !== '') {
        return stringifyValue(value)
      }
    }
    return ''
  })
}

export const resolveColor = (spec: ColorSpec | undefined, item: unknown): string => {
  if (!spec) { return 'gray' }
  const resolved = interpolate(spec.value, item)
  if (spec.map) { return spec.map[resolved] ?? spec.default ?? 'gray' }
  return resolved || spec.default || 'gray'
}

/**
 * The row's colour when — and only when — the template resolves one: '' for no `color`, for a
 * value that resolves empty with no `default`, and for a `map` miss with no `default`.
 *
 * `resolveColor` falls back to `gray`, which every row variant that always draws an accent wants.
 * An exception-only accent (the `statistic` tile's value) needs to tell "no colour" from "gray":
 * the template sets a colour only when a count is bad, and everything else stays the neutral ink.
 */
export const resolveAccent = (spec: ColorSpec | undefined, item: unknown): string => {
  if (!spec) { return '' }
  const resolved = interpolate(spec.value, item)
  if (spec.map) { return spec.map[resolved] ?? spec.default ?? '' }
  return resolved || spec.default || ''
}

/** Whether a statistic tile's border is drawn: the template's `highlight`, or its colour where there is none. */
export const resolveHighlight = (template: ItemTemplate, item: unknown): boolean => (
  template.highlight === undefined
    ? resolveAccent(template.color, item) !== ''
    : interpolate(template.highlight, item) === 'true'
)

const ROW_SLOTS: RowSlot[] = ['primaryText', 'secondaryText', 'subPrimaryText', 'subSecondaryText']

/** A slot's resolved value, and the time it names when the template asks for a time form and it is one. */
/** The ICU values an item hands a message: an object, or the JSON text of one; anything else is none. */
const paramsOf = (value: unknown): MessageParams | undefined => {
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return undefined
    }
  }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as MessageParams) : undefined
}

/**
 * A slot's words from the item's own catalog key (`<slot>KeyField`), or `undefined` where the item has none. The
 * template's own text is the literal: shown where the catalog has no entry for the key.
 */
export const keyedFields = (keyField: string | undefined, paramsField: string | undefined, item: unknown, literal: string): string | undefined => {
  const key = keyField === undefined ? undefined : resolvePath(item, keyField)
  if (typeof key !== 'string' || key.trim() === '') { return undefined }
  return resolveMessage(key.trim(), { literal, params: paramsOf(paramsField === undefined ? undefined : resolvePath(item, paramsField)) })
}

export const resolveStatus = (spec: StatusSpec, item: unknown): ResolvedStatus => {
  const tooltip = interpolate(spec.tooltip, item)
  return {
    color: interpolate(spec.color, item) || 'gray',
    icon: interpolate(spec.icon, item),
    tooltip: keyedFields(spec.tooltipKeyField, spec.tooltipParamsField, item, tooltip) ?? tooltip,
  }
}

const keyedText = (template: ItemTemplate, slot: RowSlot | 'description', item: unknown, literal: string): string | undefined =>
  keyedFields(template[`${slot}KeyField`], template[`${slot}ParamsField`], item, literal)

/**
 * The item as a row action reads it: each field `fieldKeys` names shows the catalog words its `keyField` holds, in the viewer's language, in place of
 * the item's English text, so a card says what the same row of a Table says (a Table's cell is already the translated text). Where the item has no
 * key for a field, or the catalog has no entry for it, the field stays as the item has it. Every other field is the item's own; the item is not changed.
 */
export const itemAsShown = (template: ItemTemplate | undefined, item: unknown): unknown => {
  const fieldKeys = template?.fieldKeys
  if (!fieldKeys || !item || typeof item !== 'object' || Array.isArray(item)) { return item }
  const shown: Record<string, unknown> = { ...(item as Record<string, unknown>) }
  Object.entries(fieldKeys).forEach(([field, { keyField, paramsField }]) => {
    const own = shown[field]
    const words = keyedFields(keyField, paramsField, item, typeof own === 'string' ? own : '')
    if (words !== undefined) { shown[field] = words }
  })
  return shown
}

const resolveSlotValue = (template: ItemTemplate, slot: RowSlot, item: unknown): { text: string; time?: { form: TimeForm; value: string } } => {
  // The caption's link placeholders stay in its text, for the tile to put the links there.
  const keep = slot === 'subPrimaryText' && template.subPrimaryTextLinks?.length ? new Set(template.subPrimaryTextLinks.map((link) => link.token)) : undefined
  const value = interpolate(template[slot], item, keep)
  const keyed = keyedText(template, slot, item, value)
  if (keyed !== undefined) { return { text: keyed } }
  const form = timeFormOf(template.formats?.[slot])
  if (!value || !form || !toInstant(value)) { return { text: value } }
  return { text: formatTime(value, form), time: { form, value } }
}

const resolveSlot = (template: ItemTemplate, slot: RowSlot, item: unknown): string => resolveSlotValue(template, slot, item).text

const resolveTimes = (template: ItemTemplate, item: unknown): ResolvedRow['times'] => {
  const times: ResolvedRow['times'] = {}
  if (!template.formats) { return times }
  ROW_SLOTS.forEach((slot) => {
    const { time } = resolveSlotValue(template, slot, item)
    if (time) { times[slot] = time }
  })
  return times
}

const resolveExtraTag = (template: ItemTemplate, item: unknown): ResolvedRow['extraTag'] => {
  const literal = interpolate(template.extraTag?.text, item)
  const text = keyedFields(template.extraTag?.textKeyField, template.extraTag?.textParamsField, item, literal) ?? literal
  return text ? { color: resolveColor(template.extraTag?.color, item), text } : undefined
}

const resolveLink = (template: ItemTemplate, item: unknown): ResolvedRow['link'] => {
  const text = interpolate(template.linkText, item)
  const to = interpolate(template.linkTo, item).trim()
  return text && to ? { text, to } : undefined
}

const resolveCaptionLinks = (template: ItemTemplate, item: unknown): ResolvedRow['subPrimaryLinks'] => {
  const links: ResolvedRow['subPrimaryLinks'] = {}
  template.subPrimaryTextLinks?.forEach((link) => {
    const text = interpolate(link.label, item)
    // An action wins over an address: the word runs the action.
    if (link.actionId) {
      if (text) { links[link.token] = { actionId: link.actionId, text } }
      return
    }
    const to = interpolate(link.href ?? '', item).trim()
    if (text && to) { links[link.token] = { text, to } }
  })
  return links
}

const resolveInstalled = (template: ItemTemplate, item: unknown): ResolvedRow['cardInstalled'] => {
  const version = interpolate(template.cardInstalled?.version, item).trim()
  if (!version) { return undefined }
  const latest = interpolate(template.cardInstalled?.latest, item).trim()
  return { latest: latest === version ? '' : latest, version }
}

export const resolveRow = (template: ItemTemplate, item: unknown): ResolvedRow => ({
  bar: template.bar
    ? {
      color: resolveColor(template.bar.color, item),
      label: keyedFields(template.bar.labelKeyField, template.bar.labelParamsField, item, interpolate(template.bar.label, item)) ?? interpolate(template.bar.label, item),
      percent: Math.max(0, Math.min(100, Number(interpolate(template.bar.percent, item)) || 0)),
      tooltip: interpolate(template.bar.tooltip, item),
      variant: template.bar.variant ?? 'line',
    }
    : undefined,
  cardCta: keyedFields(template.cardCtaKeyField, template.cardCtaParamsField, item, interpolate(template.cardCta, item)) ?? interpolate(template.cardCta, item),
  cardInstalled: resolveInstalled(template, item),
  color: resolveColor(template.color, item),
  description: keyedText(template, 'description', item, interpolate(template.description, item)) ?? interpolate(template.description, item),
  descriptionNote: keyedFields(template.descriptionNoteKeyField, template.descriptionNoteParamsField, item, interpolate(template.descriptionNote, item)) ?? interpolate(template.descriptionNote, item),
  extraTag: resolveExtraTag(template, item),
  highlightSlots: template.highlightSlots ?? ['primaryText'],
  highlightTerm: interpolate(template.highlightTerm, item),
  icon: interpolate(template.icon, item),
  link: resolveLink(template, item),
  navigateTo: interpolate(template.navigateTo, item),
  primaryText: resolveSlot(template, 'primaryText', item),
  secondaryText: resolveSlot(template, 'secondaryText', item),
  secondaryTextColor: template.secondaryTextColor ? resolveColor(template.secondaryTextColor, item) : undefined,
  status: template.status ? resolveStatus(template.status, item) : undefined,
  statusNote: keyedFields(template.statusNoteKeyField, template.statusNoteParamsField, item, interpolate(template.statusNote, item)) ?? interpolate(template.statusNote, item),
  subPrimaryLinks: resolveCaptionLinks(template, item),
  subPrimaryText: resolveSlot(template, 'subPrimaryText', item),
  subSecondaryText: resolveSlot(template, 'subSecondaryText', item),
  times: resolveTimes(template, item),
  trailingText: keyedFields(template.trailingTextKeyField, template.trailingTextParamsField, item, interpolate(template.trailingText, item)) ?? interpolate(template.trailingText, item),
})
