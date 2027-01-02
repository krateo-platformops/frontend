/**
 * The docked Agentiko rail (component 1/3/7/8/10/11). Read-only Q&A MVP:
 *   head    — spark+title, live/idle pill, new-thread, collapse
 *   body    — context strip (what it SEES), transcript, per-turn suggestions
 *   composer— textarea + send + the drive-via-real-controls trust note
 *
 * Unlicensed (licence.ts), it renders the locked licence panel instead (AgentikoLockedRail). The width animates 0 → `railWidth`
 * (384 by default, drag-resizable from its left edge and persisted across sessions —
 * see railWidth.ts) so the shell reflows (it never overlays);
 * toggling session history (`.apMain`'s `HistoryColumn`) widens it further by a fixed
 * HISTORY_EXTRA_WIDTH, to dock the thread list beside the transcript instead of
 * covering it. A separate "full width" toggle takes it to 100% of the shell viewport
 * instead — still a plain width reflow, not the browser Fullscreen API. All
 * driving/HITL surfaces are Phase 2/3.
 */

import { Tag } from 'antd'
import { type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import gekoThinking from '../../assets/images/agentiko/geko-thinking.webp'
import { agentikoConfig } from '../../context/agentikoConfig'
import { useConfigContext } from '../../context/ConfigContext'
import { type AppMessageKey, useTranslation } from '../../i18n'
import { useLocale } from '../../i18n/locale'
import { useLocaleBootState } from '../../i18n/LocaleBoot'
import { useWidgetTransport } from '../../transport/widgetTransport'
import { inertOutside } from '../../utils/focus'

import AgentikoBrandScope from './AgentikoBrandScope'
import AgentikoLockedRail from './AgentikoLockedRail'
import { useAgentiko } from './AgentikoProvider'
import styles from './AgentikoRail.module.css'
import AgentikoStatusPanel from './AgentikoStatusPanel'
import AgentikoTour from './AgentikoTour'
import { ChatNotice } from './ChatNotice'
import { agentikoComposerDraftStore } from './composerDraftStore'
import { ContextStrip } from './ContextStrip'
import { CreditNotice, useCreditWords } from './CreditNotice'
import { useRailFocusTrap } from './focusTrap'
import { AgentikoMark, CloseIcon, CollapseIcon, ExpandIcon, HistoryIcon, PlusIcon, SendIcon, ShrinkIcon, StopIcon } from './icons'
import { newThreadKeyShortcuts, newThreadShortcutHint, useNewThreadShortcut } from './keyboardShortcut'
import { useAgentikoCreditState } from './licence'
import { creditHoldsSend } from './llmCredit'
import { chooseNotice } from './noticeText'
import { looksLikeOpenApiDocument } from './oasAttachment'
import { MAX_PAGE_ASKS, usePageAsks } from './pageAsks'
import { railOpenerRef, railRef, returnFocusToOpener } from './railFocus'
import { HistoryColumn } from './RailHistory'
import { useRailLayout } from './railLayout'
import { useRailStatusWords } from './railStatusWords'
import { MessageBubble } from './RailTranscript'
import { clampRailWidth, getStoredRailWidth, HISTORY_EXTRA_WIDTH, historyStacks, maxDockableWidth, RAIL_MAX_WIDTH, RAIL_MIN_WIDTH, RAIL_WIDTH_STORAGE_KEY, widthAfterKey } from './railWidth'
import { approvalOutcome, approvalOwnerId } from './runSteps'
import { useScreenShared } from './screenShareStore'
import { removeArchivedThread, renameArchivedThread } from './sessionHistoryStore'
import { questionBefore, useAskAgain } from './useAskAgain'
import { useComposerAutoGrow } from './useComposerAutoGrow'
import { useLlmCredit } from './useLlmCredit'
import { SpeakBackStatus, SpeakBackToggle } from './voice/speak/SpeakBackControls'
import { agentikoSpeakBackStore } from './voice/speak/speakBackStore'
import { useVoiceBusy, VoiceButton, VoiceStatus } from './voice/VoiceControl'
import { agentikoVoiceStore } from './voice/voiceStore'
import { escapeInterruptsVoice, useVoiceWiring } from './voiceWiring'

// Curated starter prompts shown in the empty rail (before turn 1), so a zero-knowledge user
// has an obvious first move instead of a blank box. These are universal conversation openers —
// the model answers each grounded on the live page context. Deliberately generic (not data), so
// they're valid on any route; per-turn suggestions (from the model) take over after the first reply.
const STARTER_PROMPTS: AppMessageKey[] = [
  'app.agentiko.rail.starter.tour',
  'app.agentiko.rail.starter.first-composition',
  'app.agentiko.rail.starter.this-page',
]

const AgentikoRail = () => {
  const { t } = useTranslation()
  const { approvePending, attachOasDocument, availability, checking, clearOasAttachment, collect, denyPending, licensed, messages, newThread, oasAttachment, open, pendingApproval, reachable, restored, retryClaims, send, sessionId, sessions, setOpen, stop, streaming, switchToThread } = useAgentiko()
  // The run timeline's stall state: stop the turn and send its question again.
  const askAgain = useAskAgain({ send, stop, streaming })
  const widgetTransport = useWidgetTransport()
  // The tenant's LLM credit (llmCredit.ts): while it is suspended Send and the suggested prompts are held, the text box is not.
  const { config } = useConfigContext()
  // The provider reads it once for the whole app; the rail reads it itself only when it was given none (a context built without it).
  const provided = useAgentikoCreditState()
  const own = useLlmCredit({ enabled: licensed && !provided, endpoint: config?.api.TENANT_CREDIT, open, snowplowBaseUrl: config?.api.SNOWPLOW_API_BASE_URL })
  const { credit, phase: creditPhase } = provided ?? own
  const creditWords = useCreditWords(credit, creditPhase)
  const creditHold = creditHoldsSend(creditPhase)
  const { causeOf, pillWord, starterOff, unavailableWords } = useRailStatusWords({ availability, checking, creditHold, reachable, streaming })
  const statusShown = !reachable
  const approvalOwner = pendingApproval ? approvalOwnerId(messages) : undefined
  // The install's optional rail label (AGENTIKO_RAIL_BADGE). Blank counts as unset, so the header
  // keeps its live pill unless there is a label to show instead.
  const railBadge = agentikoConfig(config?.api, 'RAIL_BADGE')?.trim()
  // The install's optional chat notice (`agentikoNotice`): in the person's language, else the platform's default, else English.
  const noticeText = chooseNotice(config?.agentikoNotice, useLocale(), useLocaleBootState().read?.orgDefault ?? null)
  const creditNotice = creditWords ? <CreditNotice words={creditWords} /> : null
  // The composer draft + its PROVENANCE (purely dictated vs touched by the keyboard) live in
  // a module-level store, not `useState`: a routerVersion remount used to wipe a half-written
  // question (gone since frontend 1.8.75: the router is built once), and speak-back's whole trigger is
  // a property of HOW the draft was composed, so it has to survive any remount alongside the
  // text. See composerDraftStore.ts.
  const { text: draft } = useSyncExternalStore(agentikoComposerDraftStore.subscribe, agentikoComposerDraftStore.getSnapshot)
  // FR 25: Send (and the microphone) are held while a transcription is in flight.
  const voiceBusy = useVoiceBusy()
  // Session history (item P, split-view iteration): widens the rail to dock a thread
  // list beside the transcript (see .apRail.split). Local to the rail — not lifted into the
  // provider — because this component is also the SOLE owner of the `--agentiko-rail-width`
  // CSS var below (body-portalled overlays like the Filters Drawer inset off it); keeping both
  // in one place avoids two effects racing to set the same DOM property.
  const [historyOpen, setHistoryOpen] = useState(false)
  // Full-width mode: widens the rail to the whole shell viewport (NOT the browser Fullscreen
  // API — no chrome takeover, just the same width-only reflow the rail already does at
  // 384/640px, carried to 100%). Local to the rail for the same reason as `historyOpen`.
  const [fullWidth, setFullWidth] = useState(false)
  // R2 (railLayout.ts): on a phone an open rail always takes the whole width, live or locked; on
  // a tablet it is a sheet over the inert page (AgentikoShell below).
  const railLayout = useRailLayout()
  const phone = railLayout === 'fill'
  const sheet = railLayout === 'sheet'
  const fill = phone || (licensed && fullWidth)
  // Drag-to-resize: the user-chosen base width (see RAIL_DEFAULT_WIDTH/getStoredRailWidth above).
  // `resizing` only disables the width transition for the drag's duration — dragging with the
  // transition still on feels laggy (the rail visibly trails the cursor).
  const [railWidth, setRailWidth] = useState(getStoredRailWidth)
  const [resizing, setResizing] = useState(false)
  // Live viewport width, for the resize/history-split clamp above — see maxDockableWidth.
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  // Where the panel has no room for the list beside the conversation (its own width, see historyStacks), the open list takes the whole
  // panel and the conversation waits behind it; otherwise the list docks beside it and widens the panel, as before.
  const stacked = licensed && historyOpen && historyStacks(fill ? viewportWidth : Math.min(railWidth + HISTORY_EXTRA_WIDTH, maxDockableWidth(viewportWidth)))
  const split = licensed && historyOpen && !stacked
  // W4 KOG (FE-K2): the over-cap paste rejection note (cleared on the next successful attach).
  const [oasError, setOasError] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Auto-scroll the transcript to the latest content as it streams — but only when the user is
  // already near the bottom, so scrolling up to re-read a long reply isn't yanked back down. Each
  // streamed chunk produces a NEW `messages` array (immutable update in the provider), so this
  // effect fires per token; the ref is updated by the body's onScroll handler below.
  const stickToBottomRef = useRef(true)
  useEffect(() => {
    const el = bodyRef.current
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, streaming, pendingApproval])

  useComposerAutoGrow(textareaRef, draft)

  // Every in-rail collapse: focus goes to the header toggle FIRST, because the collapsed rail is
  // inert and would drop focus to <body> (audit X4 K3, railFocus.ts).
  const collapse = () => {
    returnFocusToOpener()
    setOpen(false)
  }

  // Where the list has the whole panel: back to the conversation (Escape, a chosen conversation, New); focus follows in the effect below (into the list: HistoryColumn).
  const leaveHistory = () => setHistoryOpen(false)
  const wasStacked = useRef(false)
  useEffect(() => {
    if (!stacked && wasStacked.current) {
      textareaRef.current?.focus()
    }
    wasStacked.current = stacked
  }, [stacked])

  // Publish the rail's actual width as a :root CSS var so body-portalled overlays (the
  // Filters Drawer) can inset their right edge and never sit over the rail — 0 when
  // closed/disabled, `railWidth` (user-resizable, defaults 384) open, +HISTORY_EXTRA_WIDTH
  // when the history split view widens it further, 100% in full-width mode.
  useEffect(() => {
    // The rail docks whenever it is open: live when licensed, the licence panel when not.
    const rawWidth = open ? railWidth + (split ? HISTORY_EXTRA_WIDTH : 0) : 0
    const dockedWidth = Math.min(rawWidth, maxDockableWidth(viewportWidth))
    const width = open && fill ? '100%' : `${dockedWidth}px`
    document.documentElement.style.setProperty('--agentiko-rail-width', width)
    return () => { document.documentElement.style.setProperty('--agentiko-rail-width', '0px') }
  }, [licensed, open, split, fill, railWidth, viewportWidth])

  // Keyboard nav: Tab cycles within the rail while it's open (see focusTrap.ts). Autofocus
  // lands in the composer on open, mirroring CommandPalette's own autofocus-on-open.
  //
  // ESCAPE IS LAYERED, and this is the rail's ONLY Escape handler. The trap listens
  // NATIVELY on the rail container and stops propagation, and React 19 delegates from the
  // ROOT — above that container — so an `onKeyDown` Escape branch on the composer can never
  // run. Every Escape meaning therefore has to be decided here, innermost first:
  //
  //   1. a spoken answer is playing  → stop the voice, leave the rail open (FR 75);
  //   2. the microphone is live      → cancel dictation, draft untouched (FR 13);
  //   3. otherwise                   → collapse, as the "Collapse rail" button does, handing
  //                                    focus to the header toggle first (railFocus.ts).
  //
  // Innermost-first is what makes Escape usable in conversation mode: the gesture that
  // interrupts a voice reading an answer must not also close the rail it was read from. A
  // pending approval is untouched at every layer; only its own dismiss/deny/5-minute
  // governor resolves it.
  useRailFocusTrap(open, railRef, () => {
    if (escapeInterruptsVoice()) { return }
    // Where the list has the whole panel, Escape goes back to the conversation before it folds the rail.
    if (stacked) {
      leaveHistory()
      return
    }
    collapse()
  })
  useEffect(() => {
    if (open) {
      textareaRef.current?.focus()
    }
  }, [open])
  // ⇧⌘O / Ctrl+Shift+O (keyboardShortcut.ts): a new thread with the cursor in the composer, so the
  // next question can be typed straight away. Only while the live rail is open.
  // In an empty thread there is nothing to start over from: the button is disabled and the chord does
  // nothing (it is still taken, so the browser's own binding does not fire instead).
  const threadEmpty = messages.length === 0
  const newThreadFromHeader = () => {
    if (threadEmpty) { return }
    newThread()
    if (stacked) { leaveHistory() }
  }
  const switchFromList = (id: string) => {
    switchToThread(id)
    if (stacked) { leaveHistory() }
  }
  const newThreadFromKeyboard = useCallback(() => {
    if (threadEmpty) { return }
    newThread()
    if (stacked) { setHistoryOpen(false) }
    textareaRef.current?.focus()
  }, [newThread, stacked, threadEmpty])
  useNewThreadShortcut(licensed && open, newThreadFromKeyboard)
  // R2: the tablet sheet lies over the page, so while it is open everything outside it is inert
  // (utils/focus.ts, as the session-expired surface does). `collapse` hands focus to the header
  // toggle first, but that toggle is still inside the inert page then, so focus stays in the sheet
  // (or has already dropped to <body>). Once the sheet has closed — the rail is inert again — the
  // release gives it to the toggle. A sheet that turned into the docked rail on a resize is still
  // open and keeps its focus.
  useEffect(() => {
    const rail = railRef.current
    if (!open || !sheet || !rail) {
      return undefined
    }
    const release = inertOutside(rail)
    return () => {
      release()
      const active = document.activeElement
      if (rail.hasAttribute('inert') && (active === document.body || rail.contains(active))) {
        railOpenerRef.current?.focus()
      }
    }
  }, [open, sheet])

  // Speak-back (voice spec §3). Three wires, all of them one-way into the store:
  //  - the operator kill-switch (AUTOPILOT_VOICE_SPEAK_BACK: "off") removes the feature and
  //    its control entirely, re-read whenever config loads;
  //  - collapsing the rail stops speech (FR 75) — the answer is out of sight, so a voice
  //    still reading it has nothing on screen to stop it;
  //  - opening an unavailable rail says once, in the console, why nothing will be spoken
  //    (FR 79) — the same courtesy the capture half owes an insecure context.
  useEffect(() => {
    agentikoSpeakBackStore.setConfigValue(agentikoConfig(config?.api, 'VOICE_SPEAK_BACK'))
  }, [config])
  useEffect(() => {
    if (open) {
      agentikoSpeakBackStore.logUnavailableOnce()
    } else {
      agentikoSpeakBackStore.cancel()
    }
  }, [open])

  // Drag-to-resize the rail from its left edge. The handle sits at x=0 inside `.apRail` (see
  // .apResizeHandle), so the rail's right edge — captured once at drag start — stays fixed for
  // the drag's duration and `anchorRight - clientX` is the new total width directly; the
  // HISTORY_EXTRA_WIDTH the split view adds is subtracted back out so `railWidth` always holds
  // just the resizable base (consistent with the CSS-var effect above and RAIL_DEFAULT_WIDTH).
  // Delete a thread from the history list. The open one is left first (newThread stops its stream, denies a pending approval and
  // archives it as it does for any new thread), then its archived copy goes, so the rail is left on a fresh empty thread.
  const deleteThread = (id: string) => {
    if (id === sessionId) { newThread() }
    removeArchivedThread(id)
  }

  // The empty rail's starters: what the page itself asks through its Agentiko buttons (pageAsks.ts), then the generic ones, three in all.
  const pageAsks = usePageAsks()
  const starters = [...pageAsks, ...STARTER_PROMPTS.map((prompt) => t(prompt))].slice(0, Math.max(STARTER_PROMPTS.length, MAX_PAGE_ASKS))

  const onResizeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const anchorRight = railRef.current?.getBoundingClientRect().right ?? window.innerWidth
    const extra = split ? HISTORY_EXTRA_WIDTH : 0
    setResizing(true)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const onMove = (moveEvent: PointerEvent) => {
      const next = clampRailWidth(anchorRight - moveEvent.clientX - extra)
      // Floor at 200 even when `extra` (the history split) leaves less room than that on a
      // narrow viewport — a small-but-usable drag range beats railWidth going negative.
      const viewportMax = Math.max(200, maxDockableWidth(window.innerWidth) - extra)
      setRailWidth(Math.min(next, viewportMax))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      setResizing(false)
      setRailWidth((current) => {
        localStorage.setItem(RAIL_WIDTH_STORAGE_KEY, String(current))
        return current
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  // The same resize from the keyboard: the handle is a focusable separator; Left/Right move the edge, Shift a larger step, Home/End the ends.
  const onResizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = widthAfterKey(railWidth, event.key, event.shiftKey, split ? HISTORY_EXTRA_WIDTH : 0, window.innerWidth)
    if (next === null) { return }
    event.preventDefault()
    setRailWidth(next)
    localStorage.setItem(RAIL_WIDTH_STORAGE_KEY, String(next))
  }

  // Live page-context snapshot for the "seeing …" strip (real cache, not memory).
  // Cheap (a synchronous map over the widget cache); recomputed each render so it
  // tracks navigation and new turns without a stale memo. Computed ABOVE the `licensed`
  // guard so the dictation hook below it stays unconditional.
  // The eye switch re-renders the rail, so the strip and dictation's hints follow it.
  useScreenShared()
  const context = licensed && open ? collect() : null

  const submit = () => {
    // Read the draft from the STORE, not the `draft` render value. Conversation mode calls
    // this straight out of the voice store's commit, in the same tick the transcript was
    // appended — before React has re-rendered — so the render value is one segment stale
    // there and would send the question without its last words.
    const text = agentikoComposerDraftStore.getSnapshot().text.trim()
    // FR 25's hold on Send belongs HERE, not only on the button: Enter is the habitual send
    // gesture, and pressing it mid-transcription would send the typed half of a question —
    // "restart the payments deployment in" — then clear the draft, so the words still
    // arriving would land in an empty composer and, if sent next, be stamped `voice`.
    if (!text || streaming || creditHold || agentikoVoiceStore.getSnapshot().phase === 'transcribing') {
      return
    }
    // Read the draft's provenance BEFORE clearing it: `voice` only when every word came from
    // dictation. That stamp rides with the turn and is what decides, at finalize, whether the
    // answer is also spoken (voice spec FR 67, with the owner's single-trigger override).
    const modality = agentikoComposerDraftStore.turnModality()
    agentikoComposerDraftStore.clear()
    send(text, { modality })
  }

  // Dictation (voice spec §2), wired one directory outside `voice/` — the ESLint fence
  // keeps the voice modules away from the transport and `send`, so the bearer, the
  // rate-limit detector and the session resume are injected from the permitted side.
  // The spoken turn sends itself (voice spec FR 11, revised): the store reports a completed
  // purely-dictated draft, the rail submits it, and the turn is stamped `voice`, so the
  // answer is spoken back AND written to the transcript like any other turn.
  useVoiceWiring(licensed && open, context, submit)

  if (!licensed) {
    return <AgentikoLockedRail onClose={collapse} open={open} sheet={sheet} width={fill ? '100%' : Math.min(railWidth, maxDockableWidth(viewportWidth))} />
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      // ENTER WHILE LISTENING ENDS THE UTTERANCE, it does not submit here (voice spec FR
      // 10). There is nothing in the composer yet to send — the audio has not been
      // transcribed. Stopping capture is what starts that, and in conversation mode the
      // finished transcript sends itself, so Enter still reads as "I'm done talking".
      if (agentikoVoiceStore.getSnapshot().phase === 'listening') {
        agentikoVoiceStore.stop()
        return
      }
      submit()
    }
    // NO ESCAPE BRANCH HERE, deliberately. The focus trap takes Escape natively on the rail
    // container and stops propagation before React's root dispatcher sees it, so a branch
    // here would be dead code that reads like live behaviour. Escape's layers (stop the
    // spoken answer / cancel dictation / collapse) all live in the trap's handler above.
  }

  // FR 57: matched on `event.code`, so macOS does not insert "µ" into the textarea, and
  // only with Alt alone — a chord that happens to include Alt belongs to someone else.
  const onRailKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // `.apRail` closes with `width: 0; overflow: clip`, not `display: none`, so its controls
    // stay mounted. The collapsed rail is `inert` and every collapse hands focus to the header
    // toggle first (railFocus.ts), so no key should reach it; the `open` test still guards the one
    // outcome that must never happen: a microphone opened into a zero-width rail, its meter, timer
    // and Cancel clipped away, which is what FR 44's collapse teardown exists to prevent.
    if (open && event.altKey && event.code === 'KeyM' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault()
      agentikoVoiceStore.toggle()
    }
  }

  // W4 KOG (FE-K2): capture a pasted OpenAPI document as a HELD attachment. The paste
  // still lands in the textarea (the model reads the doc in-context ONCE to propose the
  // mapping) — but the held copy is what publish substitutes for {"$oasAttachment":true},
  // so the document bytes go user → cluster verbatim, never model-reproduced. Over the
  // 512 KiB cap nothing is held and the note tells the user to host it (URL path).
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData('text/plain')
    if (!looksLikeOpenApiDocument(text)) {
      return
    }
    const result = attachOasDocument(text)
    setOasError(result.ok ? null : result.error)
  }

  // Pin/unpin auto-scroll: "stuck" while within ~80px of the bottom, released once the user scrolls up.
  const onBodyScroll = () => {
    const el = bodyRef.current
    if (el) {
      stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    }
  }

  const lastSuggestions = messages.length ? messages[messages.length - 1].suggestions : undefined

  // The pill is for exceptions only (streaming, offline): a permanent "live" told nobody anything.
  // On a narrow header the word is visually hidden and the pill shows its dot alone (.apLiveWord); the word stays
  // its text, so the title repeats it for the eye.
  const livePill = pillWord ? (
    <span className={`${styles.apLive} ${streaming ? '' : styles.idle}`} title={pillWord}>
      <span className={styles.apLiveDot} /><span className={styles.apLiveWord}>{pillWord}</span>
    </span>
  ) : null
  const dockedWidth = Math.min(railWidth + (split ? HISTORY_EXTRA_WIDTH : 0), maxDockableWidth(viewportWidth))

  return (
    // C8 exception: the rail's keyboard shortcuts, delegated from the controls inside it; the <aside> itself is not a control.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <aside
      aria-label={t('app.agentiko.brand.name')}
      className={`${styles.apRail} ${open ? styles.open : ''} ${open && split ? styles.split : ''} ${open && fill ? styles.full : ''} ${open && sheet ? styles.sheet : ''} ${resizing ? styles.resizing : ''}`}
      inert={!open}
      onKeyDown={onRailKeyDown}
      ref={railRef}
      style={open ? { width: fill ? '100%' : `${dockedWidth}px` } : undefined}
    >
      <div className={styles.apRailInner}>
        <div className={styles.apHead}>
          <span className={styles.apTitle}><AgentikoMark className={styles.apSpark} gradient size={20} />{t('app.agentiko.brand.name')}</span>
          {/* AGENTIKO_RAIL_BADGE: the install's label for this rail replaces the live pill. */}
          {railBadge ? (
            <Tag className={styles.apBadge} title={railBadge}>{railBadge}</Tag>
          ) : (
            livePill
          )}
          <span className={styles.apSpacer} />
          {/* Three groups, not five loose icons: threads | voice and width | close. */}
          <button
            aria-label={t('app.agentiko.rail.history')}
            aria-pressed={historyOpen}
            className={`${styles.apIc} ${historyOpen ? styles.apIcActive : ''}`}
            data-testid='agentiko-history-toggle'
            onClick={() => setHistoryOpen((prev) => !prev)}
            title={t('app.agentiko.rail.history')}
            type='button'
          >
            <HistoryIcon />
          </button>
          {/* Nothing to leave in an empty thread. aria-disabled, not disabled: it stays focusable, so the
              tooltip with its shortcut is still reachable. */}
          <button
            aria-disabled={threadEmpty}
            aria-keyshortcuts={newThreadKeyShortcuts}
            aria-label={t('app.agentiko.rail.new-thread')}
            className={styles.apIc}
            onClick={newThreadFromHeader}
            title={`${t('app.agentiko.rail.new-thread')} (${newThreadShortcutHint})`}
            type='button'
          >
            <PlusIcon />
          </button>
          <span aria-hidden='true' className={styles.apDivider} />
          <SpeakBackToggle />
          {/* On a phone the rail is always full width, so there is nothing to toggle. */}
          {phone ? null : (
            <button
              aria-label={fullWidth ? t('app.agentiko.rail.restore-width') : t('app.agentiko.rail.expand-width')}
              aria-pressed={fullWidth}
              className={`${styles.apIc} ${fullWidth ? styles.apIcActive : ''}`}
              data-testid='agentiko-fullwidth-toggle'
              onClick={() => setFullWidth((prev) => !prev)}
              title={fullWidth ? t('app.agentiko.rail.restore-width') : t('app.agentiko.rail.expand-width')}
              type='button'
            >
              {fullWidth ? <ShrinkIcon /> : <ExpandIcon />}
            </button>
          )}
          {/* On a phone the width button is not there, and the two dividers around it would stand side by side. */}
          {phone ? null : <span aria-hidden='true' className={styles.apDivider} />}
          {sheet ? (
            <button aria-label={t('app.agentiko.rail.close')} className={styles.apIc} onClick={collapse} title={t('app.agentiko.rail.close')} type='button'>
              <CloseIcon />
            </button>
          ) : (
            <button aria-label={t('app.agentiko.rail.collapse')} className={styles.apIc} onClick={collapse} title={t('app.agentiko.rail.collapse')} type='button'>
              <CollapseIcon />
            </button>
          )}
        </div>

        <div className={styles.apMain}>
          <HistoryColumn currentSessionId={sessionId} onDelete={deleteThread} onRename={renameArchivedThread} onSwitch={switchFromList} open={historyOpen} sessions={sessions} stacked={stacked} />
          {/* The chat column: transcript + composer share this width, so the composer never
              spans under the history column when the split view is open. */}
          <div className={stacked ? `${styles.apChatCol} ${styles.apChatColHidden}` : styles.apChatCol} inert={stacked}>
            {/* Above the scrolling transcript, so the reason is never scrolled out of sight. */}
            <AgentikoStatusPanel state={availability || !reachable ? { cause: causeOf, checkedAt: availability?.checkedAt, recheck: availability?.recheck ?? (() => undefined), rechecking: availability?.rechecking ?? false, status: availability?.status } : null} />
            <div className={styles.apBody} onScroll={onBodyScroll} ref={bodyRef}>
              {restored ? (
                <div className={styles.apRestored} data-testid='agentiko-restored-hint'>
                  {t('app.agentiko.rail.restored')}
                </div>
              ) : null}
              {context ? <ContextStrip context={context} /> : null}

              {/* While the status panel is up it IS the content of an empty rail: the greeting and its starter
                  prompts would be dead and would overlap it on a short window. */}
              {messages.length === 0 && !statusShown ? (
                <div className={styles.apEmpty}>
                  {/* Agentiko's mascot, the gecko (the agent's surfaces, see AgentikoBrandScope).
                      Decorative: the title below already says what this state is. */}
                  <img alt='' className={styles.apMascot} decoding='async' height={120} src={gekoThinking} width={101} />
                  <div className={styles.apEmptyTitle}>{t('app.agentiko.rail.empty.title')}</div>
                  {t('app.agentiko.rail.empty.text-ask')}
                  <div className={styles.apSuggest}>
                    {starters.map((starter, index) => (
                      <button aria-describedby={starterOff ? 'agentiko-starters-off' : undefined} className={styles.apSg} disabled={!reachable || creditHold} key={`starter-${index}`} onClick={() => send(starter)} title={starterOff} type='button'>
                        {starter}
                      </button>
                    ))}
                  </div>
                  {starterOff ? <p className={styles.apStartersOff} id='agentiko-starters-off'>{starterOff}</p> : null}
                </div>
              ) : (
                messages.map((message, index) => (
                  <MessageBubble
                    approval={pendingApproval && message.id === approvalOwner ? { onApprove: approvePending, onDeny: denyPending, pause: pendingApproval } : undefined}
                    approvalOutcome={message.approvalAt ? approvalOutcome(messages, index) : undefined}
                    key={message.id}
                    message={message}
                    onAskAgain={message.streaming ? () => askAgain(questionBefore(messages, index) ?? '') : undefined}
                    onRetryClaims={retryClaims}
                    onSignIn={message.failure ? () => { widgetTransport.onUnauthorized({}) } : undefined}
                    onTryAgain={message.failure && index === messages.length - 1 ? () => { send(questionBefore(messages, index) ?? '') } : undefined}
                    streaming={streaming}
                  />
                ))
              )}

              {lastSuggestions?.length && reachable ? (
                <div className={styles.apSuggest}>
                  {lastSuggestions.map((suggestion, index) => (
                    <button className={styles.apSg} disabled={!reachable || creditHold} key={`sg-${index}`} onClick={() => send(suggestion)} type='button'>
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className={styles.apComposer}>
              {noticeText ? (
                // Credit first, the install's notice under it; together at most a quarter of the rail (apNotices).
                <div className={styles.apNotices}>
                  {creditNotice}
                  <ChatNotice text={noticeText} />
                </div>
              ) : creditNotice}
              {oasAttachment ? (
                <div className={styles.apOas} data-testid='agentiko-oas-attachment'>
                  <span>{t('app.agentiko.rail.oas.attached', { kib: Math.max(1, Math.ceil(oasAttachment.bytes / 1024)) })}</span>
                  <button
                    aria-label={t('app.agentiko.rail.oas.remove')}
                    className={styles.apIc}
                    onClick={() => {
                      clearOasAttachment()
                      setOasError(null)
                    }}
                    title={t('app.agentiko.rail.oas.remove')}
                    type='button'
                  >×</button>
                </div>
              ) : null}
              {oasError ? <div className={styles.apOasError}>{oasError}</div> : null}
              <SpeakBackStatus />
              <VoiceStatus />
              <div className={reachable ? styles.apInput : `${styles.apInput} ${styles.apInputOff}`}>
                <textarea
                  aria-label={t('app.agentiko.rail.chat-input.aria')}
                  className={styles.apTextarea}
                  disabled={!reachable}
                  onChange={(event) => {
                    // Typing stops a spoken answer immediately (FR 75) and marks the draft
                    // keyboard-touched for good — one character is enough to make this a
                    // typed turn, which is never spoken back. It also clears a previous
                    // dictation error (FR 22): the user has moved on.
                    agentikoSpeakBackStore.cancel()
                    agentikoVoiceStore.dismissError()
                    agentikoComposerDraftStore.setTypedDraft(event.target.value)
                  }}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                  placeholder={creditWords?.placeholder ?? unavailableWords ?? t('app.agentiko.rail.chat-input.placeholder-any')}
                  ref={textareaRef}
                  rows={1}
                  value={draft}
                />
                <VoiceButton />
                {streaming ? (
                  <button aria-label={t('app.agentiko.rail.chat-input.stop')} className={styles.apSend} onClick={stop} title={t('app.agentiko.rail.chat-input.stop-title')} type='button'>
                    <StopIcon />
                  </button>
                ) : (
                  // FR 25: Send is held while a transcription is in flight — the words that
                  // are about to arrive belong in the question being sent.
                  <button aria-busy={voiceBusy} aria-label={t('app.agentiko.rail.chat-input.send')} className={styles.apSend} disabled={!reachable || creditHold || !draft.trim() || voiceBusy} onClick={submit} type='button'>
                    <SendIcon />
                  </button>
                )}
              </div>
              {unavailableWords ? (
                <button className={styles.apNoteLink} onClick={() => { document.getElementById('agentiko-status-panel')?.focus() }} type='button'>{t('app.agentiko.rail.chat-input.why')}</button>
              ) : null}
              <div className={styles.apHint}>{t('app.agentiko.rail.chat-input.hint')}</div>
              <div className={styles.apHint}>{t('app.agentiko.rail.chat-input.acts-with-permissions')}</div>
            </div>
          </div>
        </div>
      </div>
      {/* Last in the tab order, so a focus trap wraps from it to the header; it is drawn at the left edge by CSS. */}
      {open && !fill ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable separator is the window-splitter pattern: it takes the arrow keys
        <div
          aria-label={t('app.agentiko.rail.resize')}
          aria-orientation='vertical'
          aria-valuemax={RAIL_MAX_WIDTH}
          aria-valuemin={RAIL_MIN_WIDTH}
          aria-valuenow={railWidth}
          className={styles.apResizeHandle}
          data-testid='agentiko-resize-handle'
          onKeyDown={onResizeKey}
          onPointerDown={onResizeStart}
          role='separator'
          tabIndex={0}
        />
      ) : null}
    </aside>
  )
}

export default AgentikoRail

/**
 * Reflow container: wraps the app shell so the rail docks side-by-side. When the
 * rail opens, its width animates 0 → 384 and the main column (`flex:1`) shrinks —
 * the page reflows rather than being overlaid. Collapsed — or unlicensed and not opened —
 * the rail is zero-width and main takes the full width.
 */
export const AgentikoShell = ({ children }: { children: React.ReactNode }) => {
  // R2 (railLayout.ts): on a tablet the open rail is a sheet over the page, so the page behind is
  // dimmed. AgentikoRail makes it inert while the sheet is open.
  const { open } = useAgentiko()
  const sheetOpen = useRailLayout() === 'sheet' && open
  return (
    <div className={styles.shellViewport}>
      <div className={`${styles.shellMain} ${sheetOpen ? styles.underSheet : ''}`}>{children}</div>
      {sheetOpen ? <div aria-hidden='true' className={styles.sheetScrim} data-testid='agentiko-sheet-scrim' /> : null}
      <AgentikoBrandScope>
        <AgentikoRail />
        <AgentikoTour />
      </AgentikoBrandScope>
    </div>
  )
}
