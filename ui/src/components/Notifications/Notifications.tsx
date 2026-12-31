import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { App, Badge, Button, Drawer, Empty, List, Skeleton, Tooltip, Typography } from 'antd'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { offerableRoutes } from '../../context/routePath'
import { useRoutesContext } from '../../context/RoutesContext'
import { t, useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { LAYER } from '../../theme/layers'
import { nowMs } from '../../utils/clock'
import { getAccessToken } from '../../utils/getAccessToken'
import { carryScopeParams } from '../../utils/navigation'
import { resourceDetailUrl } from '../../utils/resourceUrl'
import type { SSEK8sEvent } from '../../utils/types'
import { DrawerHeader, drawerCloseProps } from '../DrawerHeader/DrawerHeader'
import HeaderIconButton from '../HeaderIconButton'

import styles from './Notifications.module.css'
import { useNotifications } from './NotificationsContext'
import { canOpenPath, groupByWarning, isNewSince, openEventPage, readSeenAt, writeSeenAt } from './notificationsModel'

const { Text } = Typography

// How many deduped events the drawer actually renders at once (the rest stay in cache). Rendering
// the full ~200-event set as antd List.Items at once was the dominant first-paint cost.
const VISIBLE_LIMIT = 50

/** The Incidents page, linked from the footer when the person's navigation has it. */
const INCIDENTS_PATH = '/incidents'

function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) { return '' }
  const diff = Date.now() - new Date(ts).getTime()
  if (diff < 60_000) { return t('app.common.time.just-now') }
  if (diff < 3_600_000) { return t('app.common.time.minutes-ago', { count: Math.floor(diff / 60_000) }) }
  if (diff < 86_400_000) { return t('app.common.time.hours-ago', { count: Math.floor(diff / 3_600_000) }) }
  return t('app.common.time.days-ago', { count: Math.floor(diff / 86_400_000) })
}

interface DedupedEvent {
  count: number
  event: SSEK8sEvent
}

function dedupeEvents(events: SSEK8sEvent[]): DedupedEvent[] {
  const groups = new Map<string, DedupedEvent>()
  for (const event of events) {
    const key = [
      event.type ?? '',
      event.reason ?? '',
      event.involvedObject.kind ?? '',
      event.involvedObject.name ?? '',
    ].join('\0')
    const existing = groups.get(key)
    if (existing) {
      existing.count += 1
      const ta = new Date(existing.event.lastTimestamp ?? existing.event.firstTimestamp ?? existing.event.eventTime ?? 0).getTime()
      const tb = new Date(event.lastTimestamp ?? event.firstTimestamp ?? event.eventTime ?? 0).getTime()
      if (tb > ta) { existing.event = event }
    } else {
      groups.set(key, { count: 1, event })
    }
  }
  return Array.from(groups.values()).sort((ea, eb) => {
    if (ea.event.type === 'Warning' && eb.event.type !== 'Warning') { return -1 }
    if (ea.event.type !== 'Warning' && eb.event.type === 'Warning') { return 1 }
    const ta = new Date(ea.event.lastTimestamp ?? ea.event.firstTimestamp ?? ea.event.eventTime ?? 0).getTime()
    const tb = new Date(eb.event.lastTimestamp ?? eb.event.firstTimestamp ?? eb.event.eventTime ?? 0).getTime()
    return tb - ta
  })
}

/**
 * Resolved plurals, keyed `apiVersion/Kind`. Module-level so the lookup happens once per kind for
 * the life of the tab — a busy cluster repeats the same handful of kinds across dozens of events.
 */
export const pluralCache = new Map<string, string>()

/** The guess this code used to ship. Kept ONLY as the fallback when discovery is unavailable. */
const naivePlural = (kind: string) => `${kind.toLowerCase()}s`

/**
 * The real plural for a kind, from snowplow's `/api-info/names`.
 *
 * This used to be `kind.toLowerCase() + 's'`, which is wrong for every kind that does not
 * pluralise by appending s — `Repository` became `repositorys`, so the notification linked to a
 * URL the apiserver has no route for and the page 404'd on an object that exists. On the the demo cluster
 * cluster that guess is wrong for 45 CRD kinds: anything ending in y (Repository → repositories),
 * in s/x/ch/sh (Checkbox → checkboxes, ComputeClass → computeclasses), and every kind whose name
 * is ALREADY plural (AgentgatewayPolicies, ClusterRules), which must not be pluralised again.
 *
 * No rule reproduces that set, which is why this asks the apiserver rather than guessing better.
 */
export async function resolvePlural(baseUrl: string, apiVersion: string, kind: string): Promise<string> {
  const key = `${apiVersion}/${kind}`
  const cached = pluralCache.get(key)
  if (cached) { return cached }

  try {
    const url = `${baseUrl}/api-info/names?apiVersion=${encodeURIComponent(apiVersion)}&kind=${encodeURIComponent(kind)}`
    const res = await fetch(url, { headers: { Authorization: `Bearer ${getAccessToken()}` } })
    if (!res.ok) { return naivePlural(kind) }
    const body = await res.json() as { plural?: string }
    if (!body.plural) { return naivePlural(kind) }
    pluralCache.set(key, body.plural)
    return body.plural
  } catch {
    // Navigation is better than no navigation: fall back to the old guess rather than dropping the
    // click. It is right for the majority of kinds and no worse than the previous behaviour.
    return naivePlural(kind)
  }
}

function toResourceUrl(event: SSEK8sEvent, plural: string): string | null {
  const obj = event.involvedObject
  if (!obj.kind || !obj.name) { return null }
  return resourceDetailUrl(obj.apiVersion ?? 'v1', plural, obj.name, obj.namespace)
}

// Memoized so a single new SSE event (which prepends one item to the list) re-renders only the
// new row, not all ~50 existing rows — keeps the live-updating drawer cheap on a busy cluster.
/** One row per (type, reason, object): the same key the dedupe groups by, minus the type. */
const rowKeyOf = (event: SSEK8sEvent): string => `${event.involvedObject.kind ?? ''}/${event.involvedObject.name ?? ''}/${event.reason ?? ''}`

interface EventItemProps {
  deduped: DedupedEvent
  /** Happened after the person last looked at the drawer. */
  isNew: boolean
  onNavigate: (url: string) => void
  /** Whether the address is a page the person's navigation can open. */
  canOpen: (url: string) => boolean
}

const EventItem = memo(function EventItem({ canOpen, deduped, isNew, onNavigate }: EventItemProps) {
  const { t } = useTranslation()
  const { count, event } = deduped
  const ts = event.lastTimestamp ?? event.firstTimestamp ?? event.eventTime
  const isWarning = event.type === 'Warning'
  const objRef = [event.involvedObject.kind, event.involvedObject.name].filter(Boolean).join('/')
  const { config } = useConfigContext()
  const obj = event.involvedObject
  // Whether the row has a DESTINATION is decidable synchronously (kind + name); only the exact
  // plural needs the apiserver. Keeping the two apart matters for a11y: the row's focusability and
  // role must not wait on a fetch, or a keyboard user gets a tab stop that is briefly inert.
  const kindAndName = Boolean(obj.kind && obj.name)
  const baseUrl = config?.api?.SNOWPLOW_API_BASE_URL ?? ''
  // WHERE the row leads is settled up front, not on click: the plural is the one thing that needs the
  // apiserver (cached per kind, so a busy cluster asks a handful of times), and a row that cannot lead
  // anywhere must look like it from the start. `null` is "still asking": the row stays a button.
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!obj.kind || !obj.name) { return undefined }
    let cancelled = false
    void resolvePlural(baseUrl, obj.apiVersion ?? 'v1', obj.kind).then((plural) => {
      if (!cancelled) { setUrl(toResourceUrl(event, plural)) }
    })
    return () => { cancelled = true }
  }, [baseUrl, event, obj.apiVersion, obj.kind, obj.name])
  const unavailable = kindAndName && url !== undefined && (url === null || !canOpen(url))
  const hasDestination = kindAndName && !unavailable

  const go = useCallback(() => {
    if (url) { onNavigate(url) }
  }, [onNavigate, url])

  return (
    <List.Item
      // a11y: `onClick` alone makes the row clickable with a mouse and unreachable without one —
      // a List.Item is not focusable, is announced as nothing, and ignores Enter and Space. Same
      // standard Table documents (WCAG 2.1.1) and ListView now shares. A row with no destination
      // stays inert, so a keyboard user never lands on a tab stop that does nothing.
      onClick={hasDestination ? go : undefined}
      onKeyDown={hasDestination
        ? (keyEvent) => {
          if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
            keyEvent.preventDefault()
            go()
          }
        }
        : undefined}
      role={hasDestination ? 'button' : undefined}
      style={hasDestination ? { cursor: 'pointer' } : undefined}
      tabIndex={hasDestination ? 0 : undefined}
    >
      <List.Item.Meta
        avatar={
          <FontAwesomeIcon
            icon={isWarning ? (['fas', 'triangle-exclamation'] as IconProp) : (['fas', 'circle-info'] as IconProp)}
            // #80 (reiteration 3): centered against the whole item via `.list .ant-list-item-meta`
            // (Notifications.module.css) rather than the old top-aligned `marginTop: 2` nudge.
            // TOKENS, AND THE WARNING ONE IS AN ACCESSIBILITY FIX (T1). This read
            // `#faad14` / `#8c8c8c`. Measured against the light ground (#FFFFFF), `#faad14` is
            // 1.90:1 — under the 3:1 minimum for a non-text icon, so the triangle that says this
            // row needs attention was the least visible thing on it. In dark mode it is 8.97:1,
            // which is why it survived: the failure only existed in one theme.
            //
            // `--warning-color` is contrast-corrected per mode — 5.81:1 light (#8A5C00) and
            // 8.93:1 dark (#FFAA00). `--faint-color` is the de-emphasised token, 5.10:1 / 4.94:1,
            // replacing a grey that passed at 3.36:1 but tracked no theme.
            style={{ color: isWarning ? 'var(--warning-color)' : 'var(--faint-color)', fontSize: 'var(--krateo-text-body)' }}
          />
        }
        description={
          <>
            <Text style={{ fontSize: 'var(--krateo-text-caption)' }} type='secondary'>
              {event.message ?? ''}
            </Text>
            {unavailable && <Text className={styles.cannotOpen}>{t('app.shell.notifications.row-unavailable-page')}</Text>}
          </>
        }
        title={
          // #80 §0.9: the reason gets its OWN line (with a Tooltip surfacing the full text on
          // hover — it can still ellipsize), and the type/count/objRef metadata drops to a second
          // line beneath, so the four elements no longer crowd + clip each other on one row.
          <div style={{ minWidth: 0 }}>
            <div style={{ alignItems: 'baseline', display: 'flex', gap: 'var(--spacing-xsm)', minWidth: 0 }}>
              {isNew && <span aria-label={t('app.shell.notifications.row-new')} className={styles.newDot} role='img' />}
              <Tooltip title={event.reason ?? ''}>
                <Text strong style={{ flex: '0 1 auto', fontSize: 'var(--krateo-text-body-sm)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {event.reason ?? ''}
                </Text>
              </Tooltip>
              {count > 1 && <Text style={{ flexShrink: 0, fontSize: 'var(--krateo-text-label-sm)' }} type='secondary'>{t('app.shell.notifications.repeat-count', { count })}</Text>}
              {ts && (
                <Tooltip title={ts}>
                  <Text style={{ flexShrink: 0, fontSize: 'var(--krateo-text-label-sm)', marginInlineStart: 'auto', whiteSpace: 'nowrap' }} type='secondary'>
                    {formatTimestamp(ts)}
                  </Text>
                </Tooltip>
              )}
            </div>
            {/* The group heading (Warnings, Other) already says the kind, so the row carries what it is about: the object.
                An event that names no type shows no tag: nothing is said where nothing is known. */}
            {objRef && (
              <Text style={{ display: 'block', fontSize: 'var(--krateo-text-label-sm)', marginTop: 'var(--spacing-xxs)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} type='secondary'>
                {objRef}
              </Text>
            )}
          </div>
        }
      />
    </List.Item>
  )
})

/**
 * The header bell + warning badge. Client-state only; it reads the shared notifications
 * context (open-state + data) so it can remount freely with the header chrome without
 * losing the drawer's open-state — that state lives in NotificationsProvider, above the
 * remount boundary. The Drawer itself is rendered by NotificationsDrawer at the stable
 * ShellRoute level (see Shell), so it never remounts and cannot flap shut.
 */
export const NotificationsBell = () => {
  const { t } = useTranslation()
  const { notifications, setOpen } = useNotifications()
  const warningCount = (notifications ?? []).filter(ev => ev.type === 'Warning').length
  const hasWarning = warningCount > 0
  // The dot says there is a warning; its name says how many, for the person who cannot see the dot, and the tooltip says the same.
  // With no warning nothing changes: no number, nothing permanent.
  const bellName = hasWarning ? t('app.shell.notifications.title-warning', { count: warningCount }) : t('app.shell.notifications.title')

  // #80 §0.7: geometry and the accessible-name requirement both come from HeaderIconButton now.
  // The Badge wrapper below stays here — the dot is this component's state, not header chrome.
  const bellButton = (
    <HeaderIconButton
      ariaLabel={bellName}
      icon={['fas', 'bell'] as IconProp}
      onClick={() => { setOpen(true) }}
      tooltip={bellName}
    />
  )

  return (
    <span className={styles.badge}>
      {hasWarning
        ? <Badge dot offset={[-4, 4]} status='warning'>{bellButton}</Badge>
        : bellButton}
    </span>
  )
}

/**
 * The notifications drawer. Rendered ONCE at the stable ShellRoute level (a sibling of the
 * global Drawer/Modal overlays), NOT inside the header chrome — so the server-driven Layout
 * widget's remounts never tear it down. Reads open-state + data from the shared context.
 */
export const NotificationsDrawer = () => {
  const { t } = useTranslation()
  const { isLoading, notifications, open, scope, setOpen } = useNotifications()
  const navigate = useNavigate()
  const { deniedRoutes, menuRoutes: allRoutes } = useRoutesContext()
  // A page the identity was refused is not one an event can open: its row says so up front.
  const menuRoutes = useMemo(() => offerableRoutes(allRoutes, deniedRoutes), [allRoutes, deniedRoutes])
  // When the person last looked, as of THIS opening: the rows newer than it carry a dot for as long as the
  // drawer stays open. Closing the drawer (or "Mark all as seen") moves the mark to now.
  const [seenAt, setSeenAt] = useState<number | null>(null)
  useEffect(() => {
    if (!open) { return undefined }
    setSeenAt(readSeenAt())
    return () => { writeSeenAt(nowMs()) }
  }, [open])
  const markAllSeen = useCallback(() => {
    writeSeenAt(nowMs())
    setSeenAt(nowMs())
  }, [])
  const canOpen = useCallback((url: string) => canOpenPath(menuRoutes, url), [menuRoutes])
  const incidentsOpenable = menuRoutes.some((route) => route.path === INCIDENTS_PATH)

  // Dedupe once per data change, not on every render. The initial GET /events seeds up to
  // MAX_EVENTS (200) and each SSE message prepends one more, so recomputing this on every
  // render (incl. every SSE tick) was O(200) of churn that stalled the drawer's first paint
  // and its live updates. Memoized → the GET-seeded list paints immediately, SSE stays cheap.
  const deduped = useMemo(() => (notifications ? dedupeEvents(notifications) : []), [notifications])
  // Cap what we actually RENDER: a notifications drawer only needs the most relevant recent
  // events (warnings already sort first), and mounting 100+ antd List.Items at once was the
  // dominant cost (it froze the tab). The full set stays in cache; we render the top slice.
  // "Show older" adds the next slice; closing the drawer starts again from the first.
  const [limit, setLimit] = useState(VISIBLE_LIMIT)
  useEffect(() => {
    if (!open) { setLimit(VISIBLE_LIMIT) }
  }, [open])
  const visible = useMemo(() => deduped.slice(0, limit), [deduped, limit])

  const groups = useMemo(() => groupByWarning(visible), [visible])
  const newCount = useMemo(() => visible.filter((row) => isNewSince(row.event, seenAt)).length, [visible, seenAt])

  const { message } = App.useApp()
  // The routes as of the latest render, read at click time: a click is judged on what the navigation holds
  // now, not on what it held when the row was drawn.
  const routesNow = useRef(menuRoutes)
  routesNow.current = menuRoutes
  const handleNavigate = useCallback((url: string) => {
    openEventPage({
      canOpen: (target) => canOpenPath(routesNow.current, target),
      // The event deep-link is a page change, so it carries the header's project scope along
      // rather than silently resetting it (see utils/navigation carryScopeParams).
      navigate: (target) => {
        setOpen(false)
        void navigate(carryScopeParams(target))
      },
      url,
      warn: () => { void message.warning(t('app.shell.notifications.page-gone')) },
    })
  }, [message, navigate, setOpen, t])

  const renderBody = () => {
    if (isLoading) {
      return <Skeleton active paragraph={{ rows: 6 }} />
    }
    if (deduped.length === 0) {
      // AN EMPTY SCOPE HAS NO OTHER SYMPTOM. When sse-proxy resolves this caller's scope to
      // nothing, the stream opens and simply never delivers — identical, from here, to a healthy
      // bell on a quiet cluster. `none` is the only way to tell, which is why the proxy sends an
      // explicit token for it (sse-proxy#34) and why an ABSENT header must not land here: an
      // older proxy does not scope at all, and saying "you may see no events" to everyone on one
      // would be the worse error.
      return scope.kind === 'none'
        ? <Empty description={t('app.shell.notifications.empty-out-of-scope')} image={Empty.PRESENTED_IMAGE_SIMPLE} />
        : (
          <Empty description={t('app.shell.notifications.empty')} image={Empty.PRESENTED_IMAGE_SIMPLE}>
            {/* The footer, and so its Incidents link, is not drawn with no events: an empty drawer was a dead end. Incidents is where
                the platform's own findings are, and it is offered only to a person who may open it, as in the footer. */}
            {incidentsOpenable && (
              <Button onClick={() => { setOpen(false); void navigate(carryScopeParams(INCIDENTS_PATH)) }} type='link'>
                {t('app.shell.notifications.open-incidents')}
              </Button>
            )}
          </Empty>
        )
    }
    const renderGroup = (rows: DedupedEvent[], label: string) => (rows.length === 0 ? null : (
      <section aria-label={label} key={label}>
        <div className={styles.groupLabel}>{label}</div>
        <List
          className={styles.list}
          dataSource={rows}
          renderItem={item => (
            <EventItem
              canOpen={canOpen}
              deduped={item}
              isNew={isNewSince(item.event, seenAt)}
              key={rowKeyOf(item.event)}
              onNavigate={handleNavigate}
            />
          )}
          size='small'
          split
        />
      </section>
    ))
    return (
      <>
        {renderGroup(groups.warnings, t('app.shell.notifications.group-warnings'))}
        {renderGroup(groups.other, t('app.shell.notifications.group-other'))}
      </>
    )
  }

  const olderCount = Math.max(0, deduped.length - limit)
  const footer = deduped.length === 0 ? null : (
    <div className={styles.footer}>
      <div className={styles.footerActions}>
        {incidentsOpenable && (
          <Button onClick={() => { setOpen(false); void navigate(carryScopeParams(INCIDENTS_PATH)) }} type='link'>
            {t('app.shell.notifications.open-incidents')}
          </Button>
        )}
        <Button disabled={newCount === 0} onClick={markAllSeen} type='text'>{t('app.shell.notifications.mark-all-seen')}</Button>
      </div>
      {olderCount > 0 && (
        <Text className={styles.cap} type='secondary'>
          {t('app.shell.notifications.showing-of', { shown: limit, total: deduped.length })}
          {' '}
          <Button className={styles.older} onClick={() => setLimit((now) => now + VISIBLE_LIMIT)} size='small' type='link'>
            {t('app.shell.notifications.show-older', { count: Math.min(olderCount, VISIBLE_LIMIT) })}
          </Button>
        </Text>
      )}
    </div>
  )

  return (
    <Drawer
      // #86 §0.10: shared close placement (X at the END, right of the title — the #80 house style),
      // now referenced from ONE source (drawerCloseProps) instead of re-declared per drawer.
      closable={drawerCloseProps.closable}
      footer={footer}
      onClose={() => setOpen(false)}
      open={open}
      // #86 §0.10: title via the shared DrawerHeader at the `prominent` tier (18px + bell icon) —
      // Notifications is deliberately more prominent than the generic/preview drawers. The extra
      // header padding stays scoped to THIS drawer (kept until a live diff confirms the tier alone
      // reproduces the height).
      styles={{ header: { paddingBottom: 'var(--spacing-md)', paddingTop: 'var(--spacing-md)' } }}
      title={<DrawerHeader emphasis='prominent' icon={['fas', 'bell'] as IconProp} tag={newCount > 0 ? t('app.shell.notifications.new-count', { count: newCount }) : undefined} title={t('app.shell.notifications.title')} />}
      width={550}
      // C23: above the working surfaces on purpose — clicking the bell must always produce a
      // drawer you can see, whatever else is open. Previously tied with the widget drawer at
      // antd's base, so which one won was DOM order rather than a decision.
      zIndex={LAYER.NOTIFICATIONS}
    >
      {open && renderBody()}
    </Drawer>
  )
}
