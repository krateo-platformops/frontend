import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Input, Modal, Tag } from 'antd'
import type { InputRef } from 'antd'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { offerableRoutes } from '../../context/routePath'
import { useRoutesContext } from '../../context/RoutesContext'
import { useSignOut } from '../../hooks/useSignOut'
import { useTranslation } from '../../i18n'
import { resolveMessage } from '../../i18n/resolve'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { getTagStyle } from '../../theme/palette'
import { nowMs } from '../../utils/clock'
import { formatAgo } from '../../utils/dateFormat'
import { carryScopeParams } from '../../utils/navigation'
import { highlightText } from '../HighlightedText'

import styles from './CommandPalette.module.css'
import type { PaletteKind, PaletteRow } from './paletteModel'
import { actionRowsOf, iconOf, matching, pageRowsOf, recentRows, rememberRecent, resourceRowsOf } from './paletteModel'
import { useSearchTypeahead } from './useSearchTypeahead'

/** The sections, in the order they are listed. A row's kind decides its section. */
const SECTION_ORDER: PaletteKind[] = ['page', 'recent', 'resource', 'action']
/** The resource types the search names, in the words the search page uses; any other type shows as sent. */
const RESOURCE_TYPE_KEY: Record<string, 'app.shell.palette.type.blueprint' | 'app.shell.palette.type.cluster' | 'app.shell.palette.type.composition' | 'app.shell.palette.type.incident'> = {
  blueprint: 'app.shell.palette.type.blueprint',
  cluster: 'app.shell.palette.type.cluster',
  composition: 'app.shell.palette.type.composition',
  incident: 'app.shell.palette.type.incident',
}
/** Before typing, the first few pages: the list stays short enough to show Recent and Actions without
 * scrolling. Typing searches all of them. */
const EMPTY_PAGES_SHOWN = 4
const SECTION_KEY = {
  action: 'app.shell.palette.section.action',
  page: 'app.shell.palette.section.page',
  recent: 'app.shell.palette.section.recent',
  resource: 'app.shell.palette.section.resource',
  seeAll: 'app.shell.search.results-aria',
} as const satisfies Record<PaletteKind, string>

// ⌘ on Mac, Ctrl elsewhere — for the visible hint only; the handler accepts both.
const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent)
const shortcutHint = isMac ? '⌘K' : 'Ctrl K'

/**
 * Global search as a ⌘K command palette. The header shows a compact trigger;
 * ⌘K (Ctrl+K off-Mac) or a click opens an overlay with an autofocused input.
 *
 * Typing shows INLINE typeahead results (UX audit #22): the same `global-search`
 * data the /search page renders, debounced + cached per term (see
 * useSearchTypeahead). ↑/↓ move the selection; Enter ON a selection (or a click)
 * SPA-navigates to that hit's own link. Plain Enter — no selection — keeps the
 * original behavior and routes to the data-driven `/search?q=…` page, which is
 * also the silent fallback whenever the typeahead fetch fails or finds nothing.
 * Lives in the engine (client state), not as a widget, like the rest of
 * HeaderChrome.
 */
const CommandPalette = () => {
  const { t, tRich } = useTranslation()
  const { signOut } = useSignOut()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const inputRef = useRef<InputRef>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const { hits, isEmpty, isError, isFetching, total } = useSearchTypeahead(open ? term : '')
  const { deniedRoutes, menuRoutes: allRoutes } = useRoutesContext()
  // A page the identity was refused is not offered, as a page or as the action that opens it.
  const menuRoutes = useMemo(() => offerableRoutes(allRoutes, deniedRoutes), [allRoutes, deniedRoutes])
  const query = term.trim()

  // What the palette lists. Empty input: the pages the person can open, what they opened lately (kept in
  // this browser only) and the actions. Typed input: the same kinds filtered by the term, plus the search
  // results; the "see all" row is always last, so Enter always has somewhere to go.
  const rows = useMemo((): PaletteRow[] => {
    if (!open) { return [] }
    const pages = pageRowsOf(menuRoutes)
    const actions = actionRowsOf(menuRoutes, { create: t('app.shell.palette.action.create-composition'), signOut: t('app.shell.palette.action.sign-out') })
    const body = query
      ? [...matching(pages, query), ...resourceRowsOf(hits), ...matching(actions, query)]
      : [...pages.slice(0, EMPTY_PAGES_SHOWN), ...recentRows(), ...actions]
    if (!query) { return body }
    // The count is the number the person finds on the search page, which keeps a hit they may not open
    // (with its reason); this list leaves such a hit out, because a row that opens nothing is a dead link.
    // `total` is the search's own count, uncapped: with more hits than the list draws it is still the number said ("See all 8 results").
    const seeAll: PaletteRow = {
      id: 'see-all',
      kind: 'seeAll',
      target: { link: `/search?q=${encodeURIComponent(query)}` },
      title: total > 0
        ? t('app.shell.palette.see-all-count', { count: total, term: query })
        : t('app.shell.palette.see-all', { term: query }),
    }
    return [...body, seeAll]
  }, [open, menuRoutes, query, hits, total, t])
  // Kinds are drawn in section order; the keyboard walks them in the order they are drawn.
  const ordered = useMemo(
    () => [...SECTION_ORDER.flatMap((kind) => rows.filter((row) => row.kind === kind)), ...rows.filter((row) => row.kind === 'seeAll')],
    [rows],
  )

  // The keyboard walks a list longer than the box: keep the selected row in view.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedIndex])

  // Global ⌘K / Ctrl+K toggles the palette from anywhere; preventDefault stops
  // the browser's own address-bar quick-search binding from stealing the combo.
  useEffect(() => {
    // `KeyboardEvent` here is the DOM global, NOT React's synthetic one — this listener is
    // registered on `window`, so React's type is the wrong shape and the overload never matched.
    // React's is imported aliased as ReactKeyboardEvent for the handlers that genuinely take it.
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const close = () => {
    setOpen(false)
    setTerm('')
    setSelectedIndex(-1)
  }

  const choose = (row: PaletteRow) => {
    if ('action' in row.target) {
      close()
      void signOut('/login')
      return
    }
    // A hit without a link (defensive: the RA always emits one) falls back to the full results page.
    // carryScopeParams: a palette jump is a page change like any other, so the header's project scope
    // (`?projects=`) must survive it instead of being dropped.
    if (row.target.link) {
      rememberRecent(row, nowMs())
      void navigate(carryScopeParams(row.target.link))
    } else if (query) {
      void navigate(carryScopeParams(`/search?q=${encodeURIComponent(query)}`))
    }
    close()
  }

  const submit = () => {
    // Enter ON a keyboard-selected row does what that row does; plain Enter keeps the original
    // full-page search behavior (also the typeahead-failure fallback).
    const selected = selectedIndex >= 0 ? ordered[selectedIndex] : undefined
    if (selected) {
      choose(selected)
      return
    }
    if (query) { void navigate(carryScopeParams(`/search?q=${encodeURIComponent(query)}`)) }
    close()
  }

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (ordered.length === 0) { return }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % ordered.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelectedIndex((prev) => (prev <= 0 ? ordered.length - 1 : prev - 1))
    }
  }

  const typeWordOf = (row: PaletteRow): string => {
    if (row.kind === 'page') { return t('app.shell.palette.type.page') }
    if (row.kind === 'action') { return t('app.shell.palette.type.action') }
    const known = RESOURCE_TYPE_KEY[row.resourceType?.toLowerCase() ?? '']
    return known ? t(known) : row.resourceType ?? ''
  }

  const renderRow = (row: PaletteRow) => {
    const index = ordered.indexOf(row)
    const word = typeWordOf(row)
    const detail = row.kind === 'recent' && row.openedAt !== undefined
      ? [row.subtitle, t('app.shell.palette.opened', { ago: formatAgo(row.openedAt) })].filter(Boolean).join(' · ')
      : row.subtitle
    return (
      <button
        aria-selected={index === selectedIndex}
        className={index === selectedIndex ? `${styles.resultRow} ${styles.resultActive}` : styles.resultRow}
        key={row.id}
        onClick={() => choose(row)}
        onMouseEnter={() => setSelectedIndex(index)}
        role='option'
        type='button'
      >
        <FontAwesomeIcon aria-hidden className={styles.rowIcon} icon={['fas', iconOf(row)] as IconProp}/>
        <span className={styles.resultText}>
          {/* P19: these names are arbitrary-length and the row truncates them: the full value rides on hover. */}
          <span className={styles.resultTitle} title={row.title}>{row.kind === 'recent' || row.kind === 'seeAll' ? row.title : highlightText(row.title, query)}</span>
          {detail && <span className={styles.resultSubtitle}>{row.kind === 'resource' ? highlightText(detail, query) : detail}</span>}
        </span>
        {row.state && <Tag className={styles.resultState} style={getTagStyle(row.state.color)}>{row.state.key ? resolveMessage(row.state.key, { literal: row.state.text, source: 'app' }) : row.state.text}</Tag>}
        {word && <span className={styles.resultType}>{word}</span>}
      </button>
    )
  }

  return (
    <>
      {/* WCAG 2.5.3: the accessible name STARTS with the text the button shows (the placeholder), then names
          the shortcut, so a voice user saying what they see reaches it. */}
      <button aria-label={t('app.shell.search.trigger-aria', { label: t('app.shell.palette.input-placeholder'), shortcut: shortcutHint })} className={styles.trigger} onClick={() => setOpen(true)} type='button'>
        <FontAwesomeIcon className={styles.triggerIcon} icon={['fas', 'magnifying-glass'] as IconProp}/>
        <span className={styles.triggerLabel}>{t('app.shell.palette.input-placeholder')}</span>
        <kbd className={styles.kbd}>{shortcutHint}</kbd>
      </button>

      <Modal
        afterOpenChange={(isOpen) => { if (isOpen) { inputRef.current?.focus() } }}
        // The palette draws no title bar, but a dialog needs a name (axe aria-dialog-name): the
        // title is the dialog's `aria-labelledby` target, kept for assistive technology only.
        className={styles.modal}
        classNames={{ header: styles.srOnly }}
        closable={false}
        footer={null}
        onCancel={close}
        open={open}
        title={t('app.shell.search.dialog-aria')}
        width={560}
      >
        <Input
          allowClear
          onChange={(event) => {
            setTerm(event.target.value)
            setSelectedIndex(-1)
          }}
          onKeyDown={onInputKeyDown}
          onPressEnter={submit}
          placeholder={t('app.shell.palette.input-placeholder')}
          prefix={<FontAwesomeIcon className={styles.modalIcon} icon={['fas', 'magnifying-glass'] as IconProp}/>}
          ref={inputRef}
          size='large'
          value={term}
        />
        {ordered.length > 0 && (
          <div aria-label={t('app.shell.search.results-aria')} className={styles.results} ref={listRef} role='listbox'>
            {SECTION_ORDER.map((kind) => {
              const section = rows.filter((row) => row.kind === kind)
              // Typed text that matches pages or resources but no action says so under the Actions heading, where the person
              // looks for it. Actions are the shell's own, held here, so this needs no search to have finished. When nothing at all
              // matches, the one line below the list says so for pages and actions together.
              const noActionHere = kind === 'action' && query && section.length === 0 && rows.some((row) => row.kind !== 'seeAll')
              if (section.length === 0 && !noActionHere) { return null }
              return (
                <div aria-labelledby={`palette-${kind}`} key={kind} role='group'>
                  <div className={styles.sectionLabel} id={`palette-${kind}`}>{t(SECTION_KEY[kind])}</div>
                  {noActionHere ? <div className={styles.noMatches}>{t('app.shell.palette.no-action-here', { term: query })}</div> : null}
                  {section.map((row) => renderRow(row))}
                </div>
              )
            })}
            {query && !rows.some((row) => row.kind !== 'seeAll') && (
              <div className={styles.noMatches}>
                {/* Said for what was searched: pages and actions here, resources over the network. While that
                    search runs, or after it failed, "no match" would be a claim nobody has checked. */}
                {isFetching
                  ? t('app.shell.search.searching')
                  : <>{t('app.shell.palette.no-action', { term: query })}{isError ? ` ${t('app.shell.palette.search-failed')}` : ''}</>}
              </div>
            )}
            {ordered.filter((row) => row.kind === 'seeAll').map((row) => renderRow(row))}
          </div>
        )}
        {isEmpty && <div className={styles.noMatches}>{t('app.shell.search.no-matches')}</div>}
        <div className={styles.hintRow}>
          <span>{tRich(selectedIndex >= 0 ? 'app.shell.search.hint-open' : 'app.shell.search.hint-enter', { key: <kbd className={styles.kbdInline}>{t('app.shell.search.key-enter')}</kbd> })}</span>
          {ordered.length > 0 && <span>{tRich('app.shell.search.hint-select', { key: <kbd className={styles.kbdInline}>↑↓</kbd> })}</span>}
          <span>{tRich('app.shell.search.hint-close', { key: <kbd className={styles.kbdInline}>Esc</kbd> })}</span>
          {isFetching && <span className={styles.searching}>{t('app.shell.search.searching')}</span>}
        </div>
      </Modal>
    </>
  )
}

export default CommandPalette
