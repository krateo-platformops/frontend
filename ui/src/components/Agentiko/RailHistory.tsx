/**
 * The session-history column docked beside the transcript (not over it — see
 * HISTORY_EXTRA_WIDTH in railWidth.ts, which widens the rail to make room).
 *
 * Split out of AgentikoRail.tsx. It keeps rendering at width:0 while closed rather than
 * unmounting, so every tabbable element inside also takes `tabIndex={-1}`: without that,
 * Tab would walk through a search box and rows that are invisible and `aria-hidden`.
 */

import { DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { Button, Input, type InputRef, Tooltip } from 'antd'
import { useEffect, useRef, useState } from 'react'

import { useTranslation } from '../../i18n'
import { formatFull } from '../../utils/dateFormat'

import styles from './AgentikoRail.module.css'
import { EvidenceIcon } from './icons'
import { MAX_THREAD_NAME, relativeTime, type ThreadSummary } from './sessionHistoryStore'

/**
 * Session history (item P, split-view iteration). A persistent column docked beside
 * the transcript — NOT a popover — so past threads stay browsable while the live conversation
 * remains visible.
 *
 * ALWAYS mounted (same convention as the rail itself, which never unmounts and instead
 * animates `.apRail`'s width 0→384): `open` drives a width-only CSS transition, 0→220,
 * in sync with the rail's own 384→640 `.split` transition (same duration/easing). Mounting it
 * only on `historyOpen` used to make it pop in at its full 220px width WHILE the rail was still
 * narrow — an instant hard squeeze of the transcript before the rail's own width caught up a
 * moment later. Animating both widths together keeps the transcript's width monotonic (it only
 * grows when opening, only shrinks when closing) instead of squeeze-then-grow.
 *
 * Re-reads the archive when it opens, and again whenever the active thread changes (a switch or
 * a new thread both change `currentSessionId`) — keeping the list in sync without a live
 * localStorage subscription. `aria-hidden` while closed, matching its zero width.
 *
 * The search box is a local, in-memory filter over `rows` (title substring match) — not
 * PageSearch's `?q=`-bound pattern, since this list isn't URL-addressable state — and the
 * query resets on close so reopening the column never lands on a stale filter. Every
 * tabbable element here also gets `tabIndex={-1}` while closed: the column keeps rendering
 * at width:0 rather than unmounting (see the rail's own convention), and without it Tab would
 * still walk through search + rows that are invisible and `aria-hidden`.
 */
export const HistoryColumn = ({ currentSessionId, onDelete, onRename, onSwitch, open, sessions, stacked = false }: {
  currentSessionId: string
  /** Remove a thread from the list kept in this browser. */
  onDelete: (sessionId: string) => void
  /** Give a thread a name; false when the name is empty. */
  onRename: (sessionId: string, name: string) => boolean
  onSwitch: (sessionId: string) => void
  open: boolean
  sessions: () => ThreadSummary[]
  /** The panel has no room for the list beside the conversation: the open list takes the whole panel. */
  stacked?: boolean
}) => {
  const { t } = useTranslation()
  const [rows, setRows] = useState<ThreadSummary[]>([])
  const [query, setQuery] = useState('')
  // One row at a time is being renamed or asked about; opening the other one closes the first.
  const [editing, setEditing] = useState<{ id: string; kind: 'delete' | 'rename'; name: string } | null>(null)
  const renameInput = useRef<InputRef>(null)
  const panel = useRef<HTMLDivElement>(null)
  const focusedIn = useRef(false)

  useEffect(() => {
    if (open) {
      setRows(sessions())
    } else {
      setQuery('')
      setEditing(null)
    }
  }, [sessions, currentSessionId, open])

  // The list that has the whole panel takes focus when it opens: its search field, or its first conversation.
  useEffect(() => {
    if (!(open && stacked)) {
      focusedIn.current = false
      return
    }
    if (!focusedIn.current && rows.length > 0) {
      focusedIn.current = true
      panel.current?.querySelector<HTMLElement>('input, button')?.focus()
    }
  }, [open, stacked, rows.length])

  useEffect(() => {
    if (editing?.kind === 'rename') { renameInput.current?.select() }
  }, [editing?.id, editing?.kind])

  const reload = () => setRows(sessions())
  const confirmDelete = (id: string) => {
    setEditing(null)
    onDelete(id)
    reload()
  }
  const saveName = () => {
    if (editing?.kind !== 'rename') { return }
    if (onRename(editing.id, editing.name)) {
      setEditing(null)
      reload()
    }
  }

  const trimmedQuery = query.trim()
  const filteredRows = trimmedQuery
    ? rows.filter((row) => row.title.toLowerCase().includes(trimmedQuery.toLowerCase()))
    : rows

  let listContent: React.ReactNode
  if (rows.length === 0) {
    listContent = <div className={styles.apHistoryEmpty}>{t('app.agentiko.history.empty')}</div>
  } else if (filteredRows.length === 0) {
    listContent = <div className={styles.apHistoryEmpty}>{t('app.agentiko.history.no-match', { query: trimmedQuery })}</div>
  } else {
    const tab = open ? 0 : -1
    listContent = filteredRows.map((row) => {
      const mine = editing?.id === row.sessionId ? editing : null
      const rowClass = `${styles.apHistoryRow} ${row.sessionId === currentSessionId ? styles.apHistoryRowActive : ''}`
      if (mine?.kind === 'rename') {
        const empty = mine.name.trim() === ''
        return (
          <div className={rowClass} key={row.sessionId}>
            <Input
              aria-invalid={empty}
              aria-label={t('app.agentiko.history.rename-field-aria')}
              data-keeps-escape=''
              data-testid='agentiko-history-rename'
              maxLength={MAX_THREAD_NAME}
              onChange={(event) => setEditing({ ...mine, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  saveName()
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  event.stopPropagation()
                  setEditing(null)
                }
              }}
              ref={renameInput}
              size='small'
              status={empty ? 'error' : undefined}
              tabIndex={tab}
              value={mine.name}
            />
            <span className={`${styles.apHistoryActions} ${styles.apHistoryActionsShown}`}>
              <Button disabled={empty} onClick={saveName} size='small' tabIndex={tab} type='primary'>{t('app.agentiko.history.rename-save')}</Button>
              <Button onClick={() => setEditing(null)} size='small' tabIndex={tab}>{t('app.agentiko.history.rename-cancel')}</Button>
            </span>
          </div>
        )
      }
      if (mine?.kind === 'delete') {
        return (
          <div className={rowClass} key={row.sessionId}>
            <span className={styles.apHistoryTitle}>{row.title}</span>
            <span className={styles.apHistoryMeta} role='status'>{t('app.agentiko.history.delete-note')}</span>
            <span className={`${styles.apHistoryActions} ${styles.apHistoryActionsShown}`}>
              <Button danger data-testid='agentiko-history-delete-confirm' onClick={() => confirmDelete(row.sessionId)} size='small' tabIndex={tab} type='primary'>{t('app.agentiko.history.delete')}</Button>
              <Button onClick={() => setEditing(null)} size='small' tabIndex={tab}>{t('app.agentiko.history.keep')}</Button>
            </span>
          </div>
        )
      }
      return (
        <div className={rowClass} key={row.sessionId}>
          <button className={styles.apHistoryMain} onClick={() => onSwitch(row.sessionId)} tabIndex={tab} type='button'>
            <span className={styles.apHistoryTitle}>{row.title}</span>
            <span className={styles.apHistoryMeta} title={formatFull(row.updatedAt)}>{t('app.agentiko.history.row-meta-messages', { count: row.messageCount, time: relativeTime(row.updatedAt) })}</span>
          </button>
          <span className={styles.apHistoryActions}>
            <Tooltip title={t('app.agentiko.history.rename')}>
              <Button aria-label={t('app.agentiko.history.rename-aria', { title: row.title })} icon={<EditOutlined />} onClick={() => setEditing({ id: row.sessionId, kind: 'rename', name: row.title })} size='small' tabIndex={tab} type='text' />
            </Tooltip>
            <Tooltip title={t('app.agentiko.history.delete')}>
              <Button aria-label={t('app.agentiko.history.delete-aria', { title: row.title })} icon={<DeleteOutlined />} onClick={() => setEditing({ id: row.sessionId, kind: 'delete', name: '' })} size='small' tabIndex={tab} type='text' />
            </Tooltip>
          </span>
        </div>
      )
    })
  }

  return (
    <div aria-hidden={!open} className={`${styles.apHistoryCol} ${open ? styles.apHistoryColOpen : ''}${open && stacked ? ` ${styles.apHistoryColStacked}` : ''}`} data-testid='agentiko-history-panel' ref={panel}>
      <div className={styles.apHistoryHead}>{t('app.agentiko.history.title')}</div>
      {rows.length > 0 ? (
        <div className={styles.apHistorySearchWrap}>
          <EvidenceIcon className={styles.apHistorySearchIcon} size={11} />
          <input
            aria-label={t('app.agentiko.history.search-aria')}
            className={styles.apHistorySearchInput}
            data-testid='agentiko-history-search'
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('app.agentiko.history.search-placeholder')}
            tabIndex={open ? 0 : -1}
            type='text'
            value={query}
          />
        </div>
      ) : null}
      <div className={styles.apHistoryList}>{listContent}</div>
    </div>
  )
}
